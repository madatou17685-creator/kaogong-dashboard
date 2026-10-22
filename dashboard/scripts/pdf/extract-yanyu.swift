// 张弓言语十二箭 · PDF 渲染 + Vision OCR
//
// 用法（由 scripts/audit-yanyu.ts 通过 spawn 参数数组调用，不拼 shell 字符串）：
//   swift extract-yanyu.swift audit --pdf <pdf> --out <json>
//   swift extract-yanyu.swift render --pdf <pdf> --page <n> --out <jpg> --ocr <json> \
//         [--dpi 250] [--quality 88]
//
// 只读源 PDF：PDFKit 不会写回文件。
// 输出：JPEG（内容哈希由 Node 侧计算并重命名）+ OCR 行文本 / bbox。

import Foundation
import CoreGraphics
import ImageIO
import PDFKit
import UniformTypeIdentifiers
import Vision

// ---------------------------------------------------------------------------
// 参数
// ---------------------------------------------------------------------------

struct Arguments {
    var command = ""
    var values: [String: String] = [:]

    init(_ raw: [String]) {
        var index = 0
        while index < raw.count {
            let item = raw[index]
            if item.hasPrefix("--") {
                let key = String(item.dropFirst(2))
                if index + 1 < raw.count, !raw[index + 1].hasPrefix("--") {
                    values[key] = raw[index + 1]
                    index += 2
                    continue
                }
                values[key] = "true"
            } else if command.isEmpty {
                command = item
            }
            index += 1
        }
    }

    func string(_ key: String) -> String? { values[key] }
    func int(_ key: String, default fallback: Int) -> Int {
        guard let raw = values[key], let value = Int(raw) else { return fallback }
        return value
    }
    func double(_ key: String, default fallback: Double) -> Double {
        guard let raw = values[key], let value = Double(raw) else { return fallback }
        return value
    }
}

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(("error: " + message + "\n").data(using: .utf8)!)
    exit(1)
}

// ---------------------------------------------------------------------------
// 渲染
// ---------------------------------------------------------------------------

func loadDocument(_ path: String) -> PDFDocument {
    guard let document = PDFDocument(url: URL(fileURLWithPath: path)) else {
        fail("cannot open PDF: \(path)")
    }
    guard document.pageCount > 0 else { fail("PDF has no pages: \(path)") }
    return document
}

/// scale = dpi / 72
func renderPage(_ page: PDFPage, scale: CGFloat) -> CGImage {
    let bounds = page.bounds(for: .mediaBox)
    let width = max(1, Int((bounds.width * scale).rounded()))
    let height = max(1, Int((bounds.height * scale).rounded()))
    let colorSpace = CGColorSpaceCreateDeviceRGB()

    guard let context = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
    ) else {
        fail("cannot create bitmap context (page \(page.label ?? "?"))")
    }

    context.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    context.scaleBy(x: scale, y: scale)
    context.translateBy(x: -bounds.origin.x, y: -bounds.origin.y)
    page.draw(with: .mediaBox, to: context)

    guard let image = context.makeImage() else {
        fail("cannot render page \(page.label ?? "?")")
    }
    return image
}

func writeJPEG(_ image: CGImage, to path: String, quality: Double) {
    let url = URL(fileURLWithPath: path) as CFURL
    guard let destination = CGImageDestinationCreateWithURL(
        url,
        UTType.jpeg.identifier as CFString,
        1,
        nil
    ) else {
        fail("cannot create JPEG destination: \(path)")
    }
    let options: [CFString: Any] = [
        kCGImageDestinationLossyCompressionQuality: quality,
    ]
    CGImageDestinationAddImage(destination, image, options as CFDictionary)
    guard CGImageDestinationFinalize(destination) else {
        fail("cannot write JPEG: \(path)")
    }
}

// ---------------------------------------------------------------------------
// Vision OCR
// ---------------------------------------------------------------------------

struct OCRLine {
    let text: String
    let x: Double
    let y: Double
    let width: Double
    let height: Double
    let confidence: Double

    var json: [String: Any] {
        [
            "text": text,
            "bbox": ["x": x, "y": y, "w": width, "h": height],
            "confidence": confidence,
        ]
    }
}

func recognize(_ image: CGImage, fast: Bool = false) -> [OCRLine] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = fast ? .fast : .accurate
    request.recognitionLanguages = ["zh-Hans", "en-US"]
    request.usesLanguageCorrection = true

    let handler = VNImageRequestHandler(cgImage: image, options: [:])
    do {
        try handler.perform([request])
    } catch {
        fail("Vision OCR failed: \(error.localizedDescription)")
    }

    let observations = request.results ?? []
    return observations.compactMap { observation in
        guard let candidate = observation.topCandidates(1).first else { return nil }
        let box = observation.boundingBox
        return OCRLine(
            text: candidate.string,
            x: Double(box.origin.x),
            y: Double(box.origin.y),
            width: Double(box.size.width),
            height: Double(box.size.height),
            confidence: Double(candidate.confidence)
        )
    }
}

/// 底部 14% 区域单独 OCR，用来读印刷页码
func bottomLines(_ image: CGImage) -> [[String: Any]] {
    let width = image.width
    let height = image.height
    let cropHeight = max(1, Int(Double(height) * 0.14))
    let rect = CGRect(x: 0, y: height - cropHeight, width: width, height: cropHeight)
    guard let cropped = image.cropping(to: rect) else { return [] }
    return recognize(cropped, fast: false).map { line in
        // 换算回整页坐标系（Vision 原点在左下）
        let pageY = (Double(height - cropHeight) + line.y * Double(cropHeight)) / Double(height)
        return [
            "text": line.text,
            "x": line.x,
            "y": pageY,
            "w": line.width,
            "h": line.height * Double(cropHeight) / Double(height),
        ]
    }
}

// ---------------------------------------------------------------------------
// 感知哈希（dHash 64bit，9x8 灰度）
// ---------------------------------------------------------------------------

func dHash(_ image: CGImage) -> String {
    let width = 9
    let height = 8
    let pixels = grayscale(image, width: width, height: height)

    var hash: UInt64 = 0
    var bit = 0
    for row in 0..<height {
        for column in 0..<(width - 1) {
            let left = pixels[row * width + column]
            let right = pixels[row * width + column + 1]
            if left > right { hash |= (1 << UInt64(bit)) }
            bit += 1
        }
    }
    return String(format: "%016llx", hash)
}

/// 32×32 灰度缩略图，用于判断整页是否真的相同（dHash 在白底页上误报率高）
func thumbnail(_ image: CGImage) -> [Int] {
    grayscale(image, width: 32, height: 32).map(Int.init)
}

func grayscale(_ image: CGImage, width: Int, height: Int) -> [UInt8] {
    let colorSpace = CGColorSpaceCreateDeviceGray()
    var pixels = [UInt8](repeating: 255, count: width * height)
    guard let context = CGContext(
        data: &pixels,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: width,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.none.rawValue
    ) else {
        fail("cannot create grayscale context")
    }
    context.interpolationQuality = .high
    context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
    return pixels
}

// ---------------------------------------------------------------------------
// 命令
// ---------------------------------------------------------------------------

func runAudit(_ args: Arguments) {
    guard let pdfPath = args.string("pdf"), let outPath = args.string("out") else {
        fail("audit requires --pdf and --out")
    }
    let document = loadDocument(pdfPath)
    let scale: CGFloat = max(72.0, args.double("dpi", default: 140)) / 72.0

    var pages: [[String: Any]] = []
    for index in 0..<document.pageCount {
        guard let page = document.page(at: index) else {
            fail("missing page \(index + 1) in \(pdfPath)")
        }
        let image = renderPage(page, scale: scale)
        let bounds = page.bounds(for: .mediaBox)
        let observed = recognize(image)
        let bottom = observed.filter { $0.y < 0.14 }.map { line -> [String: Any] in
            [
                "text": line.text,
                "x": line.x,
                "y": line.y,
                "w": line.width,
                "h": line.height,
            ]
        }
        pages.append([
            "pageIndex": index + 1,
            "label": page.label ?? "",
            "widthPt": Double(bounds.width),
            "heightPt": Double(bounds.height),
            "pixelWidth": image.width,
            "pixelHeight": image.height,
            "dhash": dHash(image),
            "thumb": thumbnail(image),
            "text": observed.map(\.text).joined(separator: "\n"),
            "bottomText": bottom.compactMap { $0["text"] as? String }.joined(separator: " "),
            "bottomLines": bottom,
        ])
    }

    let payload: [String: Any] = [
        "pdf": (pdfPath as NSString).lastPathComponent,
        "pageCount": document.pageCount,
        "pages": pages,
    ]
    let data = try! JSONSerialization.data(withJSONObject: payload, options: [.prettyPrinted, .sortedKeys])
    try! data.write(to: URL(fileURLWithPath: outPath))
}

func runRender(_ args: Arguments) {
    guard let pdfPath = args.string("pdf"),
          let pageNumber = Int(args.string("page") ?? ""),
          let outPath = args.string("out"),
          let ocrPath = args.string("ocr")
    else {
        fail("render requires --pdf --page --out --ocr")
    }
    let dpi = args.double("dpi", default: 250)
    let quality = args.double("quality", default: 88)
    let document = loadDocument(pdfPath)
    guard pageNumber >= 1, pageNumber <= document.pageCount,
          let page = document.page(at: pageNumber - 1)
    else {
        fail("page \(pageNumber) out of range 1...\(document.pageCount)")
    }

    let image = renderPage(page, scale: CGFloat(dpi / 72.0))
    writeJPEG(image, to: outPath, quality: quality / 100.0)

    let lines = recognize(image)
    let payload: [String: Any] = [
        "page": pageNumber,
        "dpi": dpi,
        "width": image.width,
        "height": image.height,
        "lines": lines.map(\.json),
        "text": lines.map(\.text).joined(separator: "\n"),
    ]
    let data = try! JSONSerialization.data(withJSONObject: payload, options: [.prettyPrinted, .sortedKeys])
    try! data.write(to: URL(fileURLWithPath: ocrPath))
}

func runThumbs(_ args: Arguments) {
    guard let pdfPath = args.string("pdf"), let outDir = args.string("outdir") else {
        fail("thumbs requires --pdf and --outdir")
    }
    let dpi = args.double("dpi", default: 110)
    let quality = args.double("quality", default: 60)
    let document = loadDocument(pdfPath)
    try! FileManager.default.createDirectory(
        atPath: outDir,
        withIntermediateDirectories: true
    )
    for index in 0..<document.pageCount {
        guard let page = document.page(at: index) else { continue }
        let image = renderPage(page, scale: CGFloat(dpi / 72.0))
        let name = String(format: "p%03d.jpg", index + 1)
        writeJPEG(
            image,
            to: (outDir as NSString).appendingPathComponent(name),
            quality: quality / 100.0
        )
    }
}

let args = Arguments(Array(CommandLine.arguments.dropFirst()))
switch args.command {
case "audit":
    runAudit(args)
case "render":
    runRender(args)
case "thumbs":
    runThumbs(args)
default:
    fail("unknown command '\(args.command)' (expected audit | render | thumbs)")
}
