import glob, wave, time, numpy as np, sherpa_onnx, scipy.signal as s
D="/tmp/pk/"
r=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=D+"encoder.int8.onnx",decoder=D+"decoder.int8.onnx",joiner=D+"joiner.int8.onnx",tokens=D+"tokens.txt",num_threads=4,model_type="nemo_transducer")
for p in sorted(glob.glob("/tmp/wavs/pos_*.wav")):
    w=wave.open(p); sr=w.getframerate(); x=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(np.float32)/32768
    x=s.resample_poly(x,16000,sr).astype(np.float32)
    t=time.time(); st=r.create_stream(); st.accept_waveform(16000,x); r.decode_stream(st)
    print(f"{len(x)/16000:.1f}s dec {time.time()-t:.2f}s | {p.split('/')[-1][4:-4]} | {st.result.text}")
