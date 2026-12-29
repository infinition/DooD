import Foundation
import ImageIO
import UniformTypeIdentifiers

enum ChatAttachment {
  static func read(_ url: URL) async -> [String:Any]? {
    guard let info = try? url.resourceValues(forKeys: [.fileSizeKey,.isRegularFileKey,.contentTypeKey]),
      info.isRegularFile == true, let size = info.fileSize, size > 0, size <= 16_777_216 else { return nil }
    let ext = url.pathExtension.lowercased()
    var result: [String:Any] = ["name":url.lastPathComponent]
    let image = info.contentType?.conforms(to:.image) == true && ext != "svg"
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
    }
    let text: String
    if image || ["pdf","docx","xlsx","pptx","odt","rtf"].contains(ext) {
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
