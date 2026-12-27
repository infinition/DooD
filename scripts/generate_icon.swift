import AppKit

let fm = FileManager.default
let dest = "dist/Dood.iconset"
try fm.createDirectory(atPath: dest, withIntermediateDirectories: true)

func loadBitmap(_ path: String) -> NSBitmapImageRep {
  let data = try! Data(contentsOf: URL(fileURLWithPath: path))
  return NSBitmapImageRep(data: data)!
}

func renderPNG(_ cgImage: CGImage, width: Int, height: Int, padding: CGFloat = 0) -> Data {
  let bitmap = NSBitmapImageRep(
    bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: height, bitsPerSample: 8,
    samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
    bytesPerRow: 0, bitsPerPixel: 0)!
  let ctx = NSGraphicsContext(bitmapImageRep: bitmap)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = ctx
  ctx.imageInterpolation = .high
  let cg = ctx.cgContext
  cg.interpolationQuality = .high
  let insetX = CGFloat(width) * padding
  let insetY = CGFloat(height) * padding
  let rect = CGRect(
    x: insetX, y: insetY, width: CGFloat(width) - insetX * 2, height: CGFloat(height) - insetY * 2)
  cg.draw(cgImage, in: rect)
  NSGraphicsContext.restoreGraphicsState()
  return bitmap.representation(using: .png, properties: [:])!
}

func croppedCGImage(_ rep: NSBitmapImageRep) -> CGImage {
  let w = rep.pixelsWide
  let h = rep.pixelsHigh
  var minX = w
  var minY = h
  var maxX = 0
  var maxY = 0
  for y in 0..<h {
    for x in 0..<w {
      if let col = rep.colorAt(x: x, y: y), col.alphaComponent > 0.04 {
        if x < minX { minX = x }
        if y < minY { minY = y }
        if x > maxX { maxX = x }
        if y > maxY { maxY = y }
      }
    }
  }
  let cg = rep.cgImage!
  guard minX <= maxX, minY <= maxY else { return cg }
  let cropRect = CGRect(x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1)
  return cg.cropping(to: cropRect) ?? cg
}

let appRep = loadBitmap("assets/app-icon.png")
let appCG = appRep.cgImage!
for n in [16, 32, 128, 256, 512] {
  for s in 1...2 {
    let px = n * s
    let path = dest + "/icon_\(n)x\(n)" + (s == 2 ? "@2x" : "") + ".png"
    try renderPNG(appCG, width: px, height: px).write(to: URL(fileURLWithPath: path))
  }
}
try renderPNG(appCG, width: 1024, height: 1024).write(
  to: URL(fileURLWithPath: ".github/Doodarium.png"))
try renderPNG(appCG, width: 180, height: 180).write(to: URL(fileURLWithPath: "Web/icon.png"))

let barRep = loadBitmap("assets/menubar-icon.png")
let barCropped = croppedCGImage(barRep)
let aspect = CGFloat(barCropped.width) / CGFloat(max(1, barCropped.height))
let h1 = 18
let w1 = max(18, Int((CGFloat(h1) * aspect).rounded()))
try renderPNG(barCropped, width: w1, height: h1, padding: 0.03).write(
  to: URL(fileURLWithPath: "dist/menubar-icon.png"))
try renderPNG(barCropped, width: w1 * 2, height: h1 * 2, padding: 0.03).write(
  to: URL(fileURLWithPath: "dist/menubar-icon@2x.png"))
