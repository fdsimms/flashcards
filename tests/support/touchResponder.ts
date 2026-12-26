import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

/**
 * React Native's own event dispatch and touch responder, run from node_modules (so with patches/ applied), over a
 * tree of plain objects in place of native views. Only what they import is stood in for.
 */

const need = createRequire(import.meta.url);
const RN = dirname(need.resolve('react-native/package.json'));
const EVENTS = join(RN, 'src/private/renderer/events');

export type Bundle = 'dev' | 'profiling' | 'prod';
type Props = Record<string, (() => unknown) | undefined>;

/** Stands in for a mounted view: what the responder reads of one is its parents and its props. */
export class View {
  constructor(readonly parent: View | null, readonly props: Props = {}) {}
  contains(other: View | null): boolean {
    for (let v = other; v; v = v.parent) if (v === this) return true;
    return false;
  }
}

function run(file: string, code: string, imports: (name: string) => unknown, dev = false) {
  const module = { exports: {} as Record<string, unknown> };
  const wrapped = vm.runInThisContext(`(function (module, exports, require, __DEV__) {${code}\n})`, { filename: file }) as (...a: unknown[]) => void;
  wrapped(module, module.exports, imports, dev);
  return module.exports;
}

const compiled = new Map<string, string>();
/** A React Native source file (Flow) as Metro would hand it to the app. */
function compile(file: string) {
  let code = compiled.get(file);
  if (code === undefined) {
    const { transform } = need('@react-native/metro-babel-transformer') as { transform: (o: object) => { ast: object } };
    const { transformFromAstSync } = need('@babel/core') as { transformFromAstSync: (ast: object, src: string, o: object) => { code: string } };
    const src = readFileSync(file, 'utf8');
    const { ast } = transform({ filename: file, src, plugins: [], options: { dev: false, enableBabelRCLookup: false, projectRoot: RN, publicPath: '', hot: false, minify: false, inlineRequires: false } });
    code = transformFromAstSync(ast, src, { configFile: false, babelrc: false, plugins: [need.resolve('@babel/plugin-transform-modules-commonjs')] }).code;
    compiled.set(file, code);
  }
  return code;
}

const esm = (exports: object) => ({ __esModule: true, ...exports });

/** The event types a touch or a keystroke sends, as native names them. */
type TopLevel = 'topTouchStart' | 'topTouchEnd' | 'topTouchCancel' | 'topSelectionChange';

/** A fresh copy of `bundle`'s dispatch, and the fingers to drive it with. */
export function touchScreen(bundle: Bundle) {
  const stands: [RegExp, unknown][] = [
    [/FabricUIManager$/, esm({ getFabricUIManager: () => null })],
    [/EventInternals$/, esm({ setTarget() {}, setCurrentTarget() {}, setBubbledPropName() {}, setCapturedPropName() {}, setEventInitTimeStamp() {} })],
    [/EventTargetInternals$/, esm({ getEventTargetParent: (v: View) => v.parent, dispatchTrustedEvent() {} })],
    [/NodeInternals$/, esm({ getCurrentProps: (v: View) => v.props, getNativeElementReference: () => null })],
    [/ReadOnlyElement$/, esm({ default: View })],
    [/ResponderEvent$/, esm({ default: class {} })],
    [/LegacySyntheticEvent$/, esm({ default: class {} })],
    [/ReactNativeEventTypeMapping$/, esm({ topLevelTypeToEventType: (t: string) => t })],
    // With no view config for an event, only the responder step runs, which is the one under test.
    [/ReactNativeViewConfigRegistry$/, esm({ customBubblingEventTypes: {}, customDirectEventTypes: {} })],
    [/ResponderTouchHistoryStore$/, esm({ default: { recordTouchTrack() {}, touchHistory: {} } })],
  ];
  const loaded = new Map<string, unknown>();
  const load = (name: string): unknown => {
    const real = /(ReactNativeResponder|dispatchNativeEvent)$/.exec(name)?.[1];
    if (real) {
      if (!loaded.has(real)) loaded.set(real, run(join(EVENTS, `${real}.js`), compile(join(EVENTS, `${real}.js`)), load));
      return loaded.get(real);
    }
    const stand = stands.find(([path]) => path.test(name));
    return stand ? stand[1] : need(name);
  };

  let handler: ((instance: unknown, type: TopLevel, payload: object) => void) | undefined;
  const file = join(RN, 'Libraries/Renderer/implementations', `ReactFabric-${bundle}.js`);
  run(file, readFileSync(file, 'utf8'), (name) => {
    if (name === 'react-native/setup-env') return {};
    if (name !== 'react-native/react-private-interface') return need(name);
    return {
      fabricUIManager: { registerEventHandler: (h: typeof handler) => { handler = h; } },
      ReactNativeViewConfigRegistry: { customBubblingEventTypes: {}, customDirectEventTypes: {}, get: () => ({}) },
      ReactNativeFeatureFlags: { enableNativeEventTargetEventDispatching: () => true },
      RawEventEmitter: { emit() {} },
      ReactFiberErrorDialog: { showErrorDialog: () => false },
      dispatchNativeEvent: (load('dispatchNativeEvent') as { default: unknown }).default,
    };
  }, bundle === 'dev');

  /** `view` is null when it's no longer on screen, which is how native reports an event for it. */
  const send = (type: TopLevel, view: View | null, fingersLeft: number) => {
    const instance = view && { stateNode: { canonical: { publicInstance: view } } };
    handler!(instance, type, { touches: Array.from({ length: fingersLeft }, (_, identifier) => ({ identifier })), changedTouches: [] });
  };
  return {
    down: (view: View, fingers = 1) => send('topTouchStart', view, fingers),
    up: (view: View | null, fingersLeft = 0) => send('topTouchEnd', view, fingersLeft),
    cancel: (view: View | null) => send('topTouchCancel', view, 0),
    /** The keyboard is another window, so typing reaches React Native as the field's caret moving, with no touch. */
    typeIn: (field: View) => send('topSelectionChange', field, 0),
  };
}
