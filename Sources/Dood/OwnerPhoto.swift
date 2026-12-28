import Foundation
import ImageIO
import UniformTypeIdentifiers

enum OwnerPhoto {
  // Keep only a small preview without original location or EXIF information.
  static func preview(_ url: URL) -> String? {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let image = CGImageSourceCreateThumbnailAtIndex(
        source, 0,
        [
          kCGImageSourceCreateThumbnailFromImageAlways: true,
          kCGImageSourceCreateThumbnailWithTransform: true,
          kCGImageSourceThumbnailMaxPixelSize: 480,
        ] as CFDictionary)
    else { return nil }
    let side = min(image.width, image.height)
    let square = CGRect(
      x: (image.width - side) / 2, y: (image.height - side) / 2,
      width: side, height: side)
    let data = NSMutableData()
    guard let crop = image.cropping(to: square),
      let context = CGContext(
        data: nil, width: 192, height: 192, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue),
      let output = CGImageDestinationCreateWithData(
        data, UTType.jpeg.identifier as CFString, 1, nil)
    else { return nil }
    context.interpolationQuality = .high
    context.draw(crop, in: CGRect(x: 0, y: 0, width: 192, height: 192))
    guard let preview = context.makeImage() else { return nil }
    CGImageDestinationAddImage(
      output, preview, [kCGImageDestinationLossyCompressionQuality: 0.88] as CFDictionary)
    guard CGImageDestinationFinalize(output) else { return nil }
    return "data:image/jpeg;base64," + data.base64EncodedString()
  }
}
