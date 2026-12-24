// hand tracking runs here so it never freezes the screen
self.exports = {}; self.module = {exports: self.exports};
let tracker;
onmessage = e => {
  const {bitmap, time} = e.data;
  try { postMessage({hands: tracker.detectForVideo(bitmap, time).landmarks}); }
  catch (err) { postMessage({error: err.message}); }
  bitmap.close();
};
(async () => {
  importScripts('vision_bundle.cjs');
  const {FilesetResolver, HandLandmarker} = module.exports;
  tracker = await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(new URL('./wasm', location.href).href),
    {baseOptions:{modelAssetPath:new URL('./hand.task', location.href).href, delegate:'CPU'}, runningMode:'VIDEO', numHands:2,
     minHandDetectionConfidence:.35, minHandPresenceConfidence:.3, minTrackingConfidence:.3});
  postMessage({ready:true});
})().catch(e => postMessage({error: e.message}));
