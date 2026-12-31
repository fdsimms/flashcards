const { withAppDelegate } = require('@expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');

// Starts JavaScript when iOS runs Franki in the background with no window, so the podcast download
// task (src/ui/reader/episodeBackgroundTask.ts) can run with Franki closed.
//
// Expo starts React Native when a window connects (ExpoAppSceneDelegate), and a background launch
// connects none: iOS ran the task, nothing was there to do it, and the time ran out
// (https://github.com/expo/expo/issues/52878). So when no window has come, this starts JavaScript by
// itself, which runs index.ts and what it imports, and no screens.
//
// No screens is the point. Expo's own proposed fix (https://github.com/expo/expo/pull/56088) opens the
// whole app in a hidden window, and overnight the phone is locked: most of Franki's settings are in the
// Keychain and can't be read then, so the app would run on the defaults, find Podcasts off, and
// unregister this very task. If Expo ships that fix, turn it off here before updating
// (tests/backgroundStart.test.ts fails when it arrives).
//
// Opening Franki afterwards goes through Expo's scene code as always. It finds JavaScript running and
// adds the screens to it, and they start only once the scene has kept the link that opened the app.
//
// Release builds only: a development build gets its JavaScript from the Mac, through the dev launcher.

/** The method is named by its Objective-C selector, so nothing depends on how Swift would spell it. */
const SELECTOR = 'initializeReactHostWithLaunchOptions:bundleConfiguration:devMenuConfiguration:';

const CALL = `#if !DEBUG
    startJavaScriptIfNoWindow(application)
#endif`;

const CODE = `/// React Native's own way to start JavaScript without a view (RCTRootViewFactory.h).
@objc private protocol FrankiHostStarting {
  @objc(${SELECTOR})
  func startHost(_ launchOptions: [AnyHashable: Any]?, bundleConfiguration: AnyObject, devMenuConfiguration: AnyObject?)
}

extension AppDelegate {
  /// Starts JavaScript when no window has connected a second after launch, as when iOS runs a background
  /// task (plugins/withBackgroundStart.js). Does nothing when JavaScript is already running.
  fileprivate func startJavaScriptIfNoWindow(_ application: UIApplication) {
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
      guard application.connectedScenes.isEmpty, let factory = self?.reactNativeFactory else {
        return
      }
      let views = factory.rootViewFactory
      guard views.responds(to: #selector(FrankiHostStarting.startHost(_:bundleConfiguration:devMenuConfiguration:))) else {
        NSLog("Franki: React Native can no longer start JavaScript without a view, so background tasks don't run.")
        return
      }
      unsafeBitCast(views, to: FrankiHostStarting.self).startHost(
        nil,
        bundleConfiguration: factory.bundleConfiguration,
        devMenuConfiguration: factory.devMenuConfiguration
      )
    }
  }
}`;

/** The app delegate with the start added. Throws when Expo's template no longer has the line it goes before. */
function addBackgroundStart(source) {
  const called = mergeContents({
    src: source, newSrc: CALL, tag: 'franki-background-start-call', comment: '//', offset: 0,
    anchor: /return super\.application\(application, didFinishLaunchingWithOptions: launchOptions\)/,
  }).contents;
  return mergeContents({
    src: called, newSrc: CODE, tag: 'franki-background-start', comment: '//', offset: 0,
    anchor: /^class ReactNativeDelegate\b/,
  }).contents;
}

const withBackgroundStart = config => withAppDelegate(config, mod => {
  mod.modResults.contents = addBackgroundStart(mod.modResults.contents);
  return mod;
});

module.exports = withBackgroundStart;
module.exports.addBackgroundStart = addBackgroundStart;
module.exports.SELECTOR = SELECTOR;
