import faulthandler, sys, time, wave; faulthandler.enable()
from pathlib import Path
sys.path.insert(0, 'services/backend')
import reflex_backend.voice as v
print('sherpa', v.sherpa_onnx, flush=True)
try:
    import sherpa_onnx; print('import ok', flush=True)
except Exception as e: print('IMPORT ERROR', repr(e), flush=True)
m = v.VoiceModel(Path('data/voice')); print(m.status(), flush=True); m.download()
while m.status()['state'] == 'downloading': time.sleep(1)
print(m.status(), m._error, flush=True)
t=time.time(); l = m.listener(); print('listener', time.time()-t, flush=True)
pcm = wave.open('diag/talk.wav').readframes(16000*30)
for i in range(0, len(pcm), 3200):
    for h in l.feed(pcm[i:i+3200]): print(h, flush=True)
