import React from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

/**
 * Starts iOS's web content process at launch, so the first template card of a review doesn't pay
 * for it. A WKWebView's first page is slow because the process behind it has to start, and
 * react-native-webview shares one process pool between all its views, so a page loaded later
 * reuses the process this one keeps alive. Without it the first card of every session showed a
 * blank card for as long as that took, while every card after it (loaded into a warm process, and
 * the next one ahead of time: `CardWebView`'s `hidden`) came up at once.
 *
 * One empty page, 1 point square, out of sight, taking no taps and no VoiceOver focus. It stays
 * mounted: a process with no view left is shut down again.
 */
export function WebViewWarmup() {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
    >
      <WebView source={{ html: '<html><body></body></html>' }} originWhitelist={['*']} />
    </View>
  );
}
