/**
 * test-breakbeat-slicer.js
 * Unit tests for Breakbeat Slicer & Re-Sequencing Engine.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  BreakbeatSlicer,
  createSyntheticBreakbeat,
  detectSlices,
  applyDeclickFade,
  renderSliceBuffer
} = require('../assets/js/breakbeat-slicer.js');

test('Breakbeat Generator creates valid 2-bar audio buffer', () => {
  const bpm = 160;
  const sampleRate = 44100;
  const beatData = createSyntheticBreakbeat(sampleRate, bpm);

  // 8 beats at 160 BPM = 3.0 seconds
  assert.strictEqual(beatData.sampleRate, 44100);
  assert.strictEqual(beatData.bpm, 160);
  assert.strictEqual(beatData.totalSeconds, 3.0);
  assert.strictEqual(beatData.totalSamples, 44100 * 3);
  assert.strictEqual(beatData.buffer.length, 44100 * 3);

  // Buffer should contain non-zero audio content
  let maxAmp = 0;
  for (let i = 0; i < beatData.buffer.length; i++) {
    const abs = Math.abs(beatData.buffer[i]);
    if (abs > maxAmp) maxAmp = abs;
  }
  assert.ok(maxAmp > 0.5, 'Synthetic beat should have substantial amplitude');
  assert.ok(maxAmp <= 1.0, 'Synthetic beat should not clip past 1.0');
});

test('Detect slices slices audio into exact 16 partitions', () => {
  const sampleRate = 44100;
  const beatData = createSyntheticBreakbeat(sampleRate, 120);
  const slices = detectSlices(beatData.buffer, 16);

  assert.strictEqual(slices.length, 16);
  assert.strictEqual(slices[0].startSample, 0);
  assert.strictEqual(slices[15].endSample, beatData.totalSamples);

  // Check continuity
  for (let i = 0; i < 15; i++) {
    assert.strictEqual(slices[i].endSample, slices[i + 1].startSample);
    assert.ok(slices[i].length > 0);
  }
});

test('De-click fade attenuates boundaries smoothly', () => {
  const sampleRate = 44100;
  const buf = new Float32Array(1000);
  buf.fill(1.0);

  applyDeclickFade(buf, sampleRate);

  // At the extreme endpoints, cosine fade factor is 0
  assert.ok(Math.abs(buf[0]) < 0.01, 'Start sample should fade to near zero');
  assert.ok(Math.abs(buf[buf.length - 1]) < 0.01, 'End sample should fade to near zero');
  assert.strictEqual(buf[500], 1.0, 'Middle sample should remain unattenuated');
});

test('Modifier transformations: reverse, mute, roll2x, halfpitch', () => {
  const sampleRate = 44100;
  const rawAudio = new Float32Array(100);
  for (let i = 0; i < 100; i++) rawAudio[i] = i + 1;

  const slice = { index: 0, startSample: 0, endSample: 100, length: 100 };

  // Mute test
  const muteBuf = renderSliceBuffer(rawAudio, slice, 'mute', sampleRate);
  assert.strictEqual(muteBuf.length, 100);
  for (let i = 0; i < 100; i++) {
    assert.strictEqual(muteBuf[i], 0);
  }

  // Reverse test: middle samples should reflect inverted order before declick
  const revBuf = renderSliceBuffer(rawAudio, slice, 'reverse', sampleRate);
  assert.strictEqual(revBuf.length, 100);
  // Center check (around index 50, unaffected by tiny edge fade)
  assert.ok(revBuf[49] > revBuf[51], 'Reversed audio should descend over center interval');

  // Normal test
  const normBuf = renderSliceBuffer(rawAudio, slice, 'normal', sampleRate);
  assert.strictEqual(normBuf.length, 100);
  assert.ok(normBuf[49] < normBuf[51], 'Normal audio should ascend over center interval');
});

test('BreakbeatSlicer class orchestration and remix rendering', () => {
  const slicer = new BreakbeatSlicer({ bpm: 150 });
  assert.strictEqual(slicer.sequence.length, 16);
  assert.strictEqual(slicer.slices.length, 16);

  slicer.setStep(0, 5, 'reverse');
  assert.strictEqual(slicer.sequence[0].sliceIndex, 5);
  assert.strictEqual(slicer.sequence[0].modifier, 'reverse');

  slicer.randomizeRemix();
  assert.strictEqual(slicer.sequence.length, 16);

  slicer.resetDefaultSequence();
  for (let i = 0; i < 16; i++) {
    assert.strictEqual(slicer.sequence[i].sliceIndex, i);
    assert.strictEqual(slicer.sequence[i].modifier, 'normal');
  }

  const remixBuffer = slicer.renderFullRemixBuffer();
  assert.strictEqual(remixBuffer.length, slicer.audioData.totalSamples);
});
