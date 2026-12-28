import CoreServices
import Foundation

// The stream owns its callback until invalidation, including callbacks already queued.
final class DocumentEvents {
  private final class Receiver {
    let notify: @Sendable ([String]?) -> Void
    init(_ notify: @escaping @Sendable ([String]?) -> Void) { self.notify = notify }
  }
  private let stream: FSEventStreamRef
  private let queue = DispatchQueue(label: "com.infinition.Dood.documentChanges", qos: .utility)

  init?(folder: URL, notify: @escaping @Sendable ([String]?) -> Void) {
    let receiver = Receiver(notify)
    var context = FSEventStreamContext(
      version: 0, info: Unmanaged.passUnretained(receiver).toOpaque(),
      retain: { ptr in
        guard let ptr else { return nil }
        return UnsafeRawPointer(Unmanaged<Receiver>.fromOpaque(ptr).retain().toOpaque())
      },
      release: { ptr in
        if let ptr { Unmanaged<Receiver>.fromOpaque(ptr).release() }
      }, copyDescription: nil)
    let callback: FSEventStreamCallback = { _, ptr, count, raw, flags, _ in
      guard let ptr else { return }
      let box = Unmanaged<Receiver>.fromOpaque(ptr).takeUnretainedValue()
      let paths = raw.assumingMemoryBound(to: UnsafePointer<CChar>.self)
      let rescan = UInt32(
        kFSEventStreamEventFlagMustScanSubDirs | kFSEventStreamEventFlagRootChanged
          | kFSEventStreamEventFlagItemIsDir | kFSEventStreamEventFlagUserDropped
          | kFSEventStreamEventFlagKernelDropped)
      var changes = [String]()
      for i in 0..<count {
        if flags[i] & rescan != 0 || count > 512 {
          box.notify(nil)
          return
        }
        let path = String(cString: paths[i])
        if DocumentReader.supported(URL(fileURLWithPath: path)) { changes.append(path) }
      }
      if !changes.isEmpty { box.notify(changes) }
    }
    let options = FSEventStreamCreateFlags(
      kFSEventStreamCreateFlagFileEvents | kFSEventStreamCreateFlagWatchRoot)
    guard
      let handle = withExtendedLifetime(
        receiver,
        {
          FSEventStreamCreate(
            nil, callback, &context, [folder.path] as CFArray,
            FSEventStreamEventId(kFSEventStreamEventIdSinceNow), 0.7, options)
        })
    else { return nil }
    FSEventStreamSetDispatchQueue(handle, queue)
    guard FSEventStreamStart(handle) else {
      FSEventStreamInvalidate(handle)
      FSEventStreamRelease(handle)
      return nil
    }
    stream = handle
  }
  deinit {
    FSEventStreamStop(stream)
    FSEventStreamInvalidate(stream)
    FSEventStreamRelease(stream)
  }
}
