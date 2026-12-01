import AVFoundation
import ExpoModulesCore

/// expo-audio doesn't say where sound is going. Bluetooth headphones let their link sleep after a few
/// seconds of quiet and lose the first half second or so of the next sound while it wakes, which is
/// all of a one-word recording, so the app wakes the link first when this says the route is Bluetooth
/// (src/ui/useOutputWake.ts). Reading the route asks for no permission.
///
/// It also reports the system volume and whether sound would come from the iPhone's own speaker, for
/// Review's volume warning (src/ui/useOutputVolume.ts, src/core/volumeWarning.ts). iOS reports the
/// volume, and its changes, only while the app's audio session is active, so reading it activates the
/// session first. Franki's session mixes with other apps' (`idleMode`), so that stops nothing playing.
public class AudioRouteModule: Module {
  private var volumeObservation: NSKeyValueObservation?
  private var routeObserver: NSObjectProtocol?

  private static func output() -> [String: Any] {
    let session = AVAudioSession.sharedInstance()
    try? session.setActive(true)
    return [
      "volume": Double(session.outputVolume),
      "speaker": session.currentRoute.outputs.contains { $0.portType == .builtInSpeaker },
    ]
  }

  public func definition() -> ModuleDefinition {
    Name("AudioRoute")

    Events("onOutputChange")

    Function("isBluetoothOutput") { () -> Bool in
      let bluetooth: [AVAudioSession.Port] = [.bluetoothA2DP, .bluetoothLE, .bluetoothHFP]
      return AVAudioSession.sharedInstance().currentRoute.outputs.contains { bluetooth.contains($0.portType) }
    }

    /// The volume (0 to 1) and whether the iPhone's speaker is the route, now.
    Function("output") { () -> [String: Any] in
      Self.output()
    }

    /// Sends `onOutputChange` with `output()` when the volume buttons are pressed or the route changes
    /// (headphones in or out).
    OnStartObserving {
      let session = AVAudioSession.sharedInstance()
      try? session.setActive(true)
      self.volumeObservation = session.observe(\.outputVolume, options: [.new]) { [weak self] _, _ in
        self?.sendEvent("onOutputChange", Self.output())
      }
      self.routeObserver = NotificationCenter.default.addObserver(
        forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main
      ) { [weak self] _ in
        self?.sendEvent("onOutputChange", Self.output())
      }
    }

    OnStopObserving {
      self.volumeObservation?.invalidate()
      self.volumeObservation = nil
      if let observer = self.routeObserver { NotificationCenter.default.removeObserver(observer) }
      self.routeObserver = nil
    }
  }
}
