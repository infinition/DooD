import Foundation
import ImageIO
import XCTest

@testable import Dood

final class OwnerPhotoTests: XCTestCase {
  func testPreviewHasFixedSizeAndNoLocationMetadata() throws {
    let source = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
      .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent(
        "Web/dood.webp")
    let uri = try XCTUnwrap(OwnerPhoto.preview(source))
    let bytes = try XCTUnwrap(
      Data(base64Encoded: String(uri.dropFirst("data:image/jpeg;base64,".count))))
    let image = try XCTUnwrap(CGImageSourceCreateWithData(bytes as CFData, nil))
    let attributes = try XCTUnwrap(
      CGImageSourceCopyPropertiesAtIndex(image, 0, nil) as? [String: Any])
    XCTAssertEqual(attributes[kCGImagePropertyPixelWidth as String] as? Int, 192)
    XCTAssertEqual(attributes[kCGImagePropertyPixelHeight as String] as? Int, 192)
    XCTAssertNil(attributes[kCGImagePropertyGPSDictionary as String])
    XCTAssertNil(OwnerPhoto.preview(source.appendingPathComponent("missing")))
  }
}
