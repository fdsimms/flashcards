import ExpoModulesCore
import ImageIO
import Vision

/// Read a photo (src/reader/photoText.ts): the text in an image file, recognized on the phone with
/// Vision's VNRecognizeTextRequest. Each piece of text comes back with its box, top-left origin and
/// 0...1 across the upright image, and TypeScript puts them in reading order. It reads only the file
/// it's given and sends nothing anywhere. `supportedLanguages` is what this iPhone can read, since
/// Apple doesn't publish the list and it grows with iOS.
public class TextRecognitionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TextRecognition")

    AsyncFunction("supportedLanguages") { () throws -> [String] in
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      return try request.supportedRecognitionLanguages()
    }

    AsyncFunction("recognize") { (uri: String, languages: [String]) throws -> [[String: Any]] in
      guard let url = URL(string: uri), url.isFileURL else { throw NotAFileException(uri) }
      // The photo's own orientation, so a picture taken sideways is read upright.
      var orientation = CGImagePropertyOrientation.up
      if let source = CGImageSourceCreateWithURL(url as CFURL, nil),
         let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
         let raw = properties[kCGImagePropertyOrientation] as? UInt32,
         let given = CGImagePropertyOrientation(rawValue: raw) {
        orientation = given
      }
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.usesLanguageCorrection = true
      if !languages.isEmpty { request.recognitionLanguages = languages }
      let handler = VNImageRequestHandler(url: url, orientation: orientation, options: [:])
      do {
        try handler.perform([request])
      } catch {
        throw CannotReadException(error.localizedDescription)
      }
      return (request.results ?? []).compactMap { observation in
        guard let best = observation.topCandidates(1).first else { return nil }
        let box = observation.boundingBox
        return [
          "text": best.string,
          "x": Double(box.minX),
          "y": Double(1 - box.maxY),
          "w": Double(box.width),
          "h": Double(box.height),
        ]
      }
    }
  }
}

internal final class NotAFileException: GenericException<String> {
  override var reason: String { "Not a file on the phone: \(param)" }
}

internal final class CannotReadException: GenericException<String> {
  override var reason: String { "Couldn't read the photo: \(param)" }
}
