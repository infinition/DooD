import AVFoundation
import Speech

/// Only a transcript is sent to the editor. No recording is written to disk.
final class VoiceDraft {
  private var id: UUID?
  private var engine: AVAudioEngine?
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var recognition: SFSpeechRecognitionTask?
  private var timeout: DispatchWorkItem?
  private var send: ((String, String) -> Void)?

  func start(locale: String, send: @escaping (String, String) -> Void) {
    stop()
    let current = UUID()
    id = current
    self.send = send
    guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: locale)),
      recognizer.supportsOnDeviceRecognition else { return stop("voiceUnavailable") }
    AVCaptureDevice.requestAccess(for: .audio) { [weak self] allowed in
      DispatchQueue.main.async {
        guard let self, self.id == current else { return }
        guard allowed else { return self.stop("voiceDenied") }
        SFSpeechRecognizer.requestAuthorization { [weak self] result in
          DispatchQueue.main.async {
            guard let self, self.id == current else { return }
            guard result == .authorized else { return self.stop("voiceDenied") }
            self.listen(recognizer, current)
          }
        }
      }
    }
  }

  private func listen(_ recognizer: SFSpeechRecognizer, _ current: UUID) {
    let audio = AVAudioEngine()
    let format = audio.inputNode.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0,
      recognizer.supportsOnDeviceRecognition else { return stop("voiceUnavailable") }
    let input = SFSpeechAudioBufferRecognitionRequest()
    input.requiresOnDeviceRecognition = true
    input.shouldReportPartialResults = true
    request = input
    engine = audio
    audio.inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
      input.append(buffer)
    }
    recognition = recognizer.recognitionTask(with: input) { [weak self] result, error in
      DispatchQueue.main.async {
        guard let self, self.id == current else { return }
        if let result { self.send?("text", result.bestTranscription.formattedString) }
        if result?.isFinal == true { self.stop() }
        else if error != nil { self.stop("voiceUnavailable") }
      }
    }
    do { try audio.start() } catch { return stop("voiceUnavailable") }
    send?("listening", "")
    let end = DispatchWorkItem { [weak self] in
      guard self?.id == current else { return }
      self?.stop()
    }
    timeout = end
    DispatchQueue.main.asyncAfter(deadline: .now() + 60, execute: end)
  }

  func stop(_ reason: String = "done") {
    id = nil
    timeout?.cancel()
    timeout = nil
    engine?.stop()
    engine?.inputNode.removeTap(onBus: 0)
    engine = nil
    request?.endAudio()
    request = nil
    recognition?.cancel()
    recognition = nil
    send?(reason, "")
    send = nil
  }
}
