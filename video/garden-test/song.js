// The style test is silent: write a silent track so mux and preview work.
const path = require('path');
const { SR, Bus } = require('./engine/audio/dsp');
const MIX = require('./engine/audio/mix');
const { DURATION } = require('./score');
const mix = new Bus(Math.ceil(DURATION * SR));
MIX.writeWav(path.join(__dirname, 'out', 'music.wav'), mix);
console.log('wrote out/music.wav (silent)');
