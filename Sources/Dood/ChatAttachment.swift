import Foundation
import ImageIO
import Vision
import UniformTypeIdentifiers

enum ChatAttachment {
  static func read(_ url: URL) async -> [String:Any]? {
    guard let info = try? url.resourceValues(forKeys: [.fileSizeKey,.isRegularFileKey,.contentTypeKey]),
      info.isRegularFile == true, let size = info.fileSize, size > 0, size <= 16_777_216 else { return nil }
    let ext = url.pathExtension.lowercased()
    var result: [String:Any] = ["name":url.lastPathComponent]
    let image = info.contentType?.conforms(to:.image) == true && ext != "svg"
    var imageText = ""
    if image {
      guard let source = CGImageSourceCreateWithURL(url as CFURL,nil),
        let thumb = CGImageSourceCreateThumbnailAtIndex(source,0,[
          kCGImageSourceCreateThumbnailFromImageAlways:true,
          kCGImageSourceCreateThumbnailWithTransform:true,
          kCGImageSourceThumbnailMaxPixelSize:1400
        ] as CFDictionary) else { return nil }
      let data = NSMutableData()
      guard let dst = CGImageDestinationCreateWithData(data,UTType.jpeg.identifier as CFString,1,nil) else { return nil }
      CGImageDestinationAddImage(dst,thumb,[kCGImageDestinationLossyCompressionQuality:0.82] as CFDictionary)
      guard CGImageDestinationFinalize(dst) else { return nil }
      result["jpeg"] = data.base64EncodedString()
      if let preview = CGImageSourceCreateThumbnailAtIndex(source,0,[
        kCGImageSourceCreateThumbnailFromImageAlways:true,
        kCGImageSourceCreateThumbnailWithTransform:true,
        kCGImageSourceThumbnailMaxPixelSize:240
      ] as CFDictionary) {
        let pData = NSMutableData()
        if let pDst = CGImageDestinationCreateWithData(pData,UTType.jpeg.identifier as CFString,1,nil) {
          CGImageDestinationAddImage(pDst,preview,[kCGImageDestinationLossyCompressionQuality:0.72] as CFDictionary)
          if CGImageDestinationFinalize(pDst) {
            result["thumb"] = pData.base64EncodedString()
          }
        }
      }
      // Keep OCR bounded to the thumbnail; the original can contain tens of megapixels.
      let recognition = VNRecognizeTextRequest()
      recognition.recognitionLevel = .fast
      recognition.usesLanguageCorrection = false
      try? VNImageRequestHandler(cgImage:thumb,options:[:]).perform([recognition])
      imageText = (recognition.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator:"\n")
    }
    let text: String
    if image {
      text = String(imageText.prefix(12000))
      result["partial"] = imageText.count > 12000
    } else if ["pdf","docx","xlsx","pptx","odt","rtf"].contains(ext) {
      let extracted = await ExtendedTools.readExtract(path:url.path,maxChars:12000)
      text = extracted["content"] as? String ?? ""
      result["partial"] = extracted["truncated"] as? Bool == true || text.count >= 12000
    } else {
      guard let raw = try? String(contentsOf:url,encoding:.utf8), !raw.contains("\0") else { return nil }
      text = String(raw.prefix(12000))
      result["partial"] = raw.count > 12000
    }
    guard !text.isEmpty || image else { return nil }
    result["text"] = text
    return result
  }
}
