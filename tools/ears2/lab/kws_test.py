import sys, glob, wave, numpy as np, sentencepiece as spm, sherpa_onnx
D="/tmp/kws/"
sp=spm.SentencePieceProcessor(model_file=D+"bpe.model")
phr={"oye capri":"oye_capri","hey capri":"hey_capri","hola capri":"hola_capri","capri":"capri","ey capri":"ey_capri"}
score=float(sys.argv[1]) if len(sys.argv)>1 else 1.5
thr=float(sys.argv[2]) if len(sys.argv)>2 else 0.25
lines=[]
for p,tag in phr.items():
    toks=sp.encode(p,out_type=str); print(p,toks)
    lines.append(" ".join(toks)+f" :{score} #{thr} @{tag}")
open("/tmp/kws/my_keywords.txt","w").write("\n".join(lines)+"\n")
sfx="chunk-16-left-64.int8.onnx"
kws=sherpa_onnx.KeywordSpotter(tokens=D+"tokens.txt",encoder=D+"encoder-epoch-20-avg-2-"+sfx,decoder=D+"decoder-epoch-20-avg-2-"+sfx,joiner=D+"joiner-epoch-20-avg-2-"+sfx,keywords_file=D+"my_keywords.txt",num_threads=2,keywords_score=score,keywords_threshold=thr)
def run(path):
    w=wave.open(path); sr=w.getframerate(); x=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(np.float32)/32768
    if sr!=16000:
        import scipy.signal as s; x=s.resample_poly(x,16000,sr).astype(np.float32)
    x=np.concatenate([np.zeros(8000,np.float32),x,np.zeros(16000,np.float32)])
    st=kws.create_stream(); hits=[]
    for i in range(0,len(x),1600):
        st.accept_waveform(16000,x[i:i+1600])
        while kws.is_ready(st):
            kws.decode_stream(st); r=kws.get_result(st)
            if r: hits.append(r); kws.reset_stream(st)
    return hits
import collections
tp=fp=n_pos=n_neg=0; miss=[]; fps=[]
for p in sorted(glob.glob("/tmp/wavs/*.wav")):
    h=run(p); kind=p.split("/")[-1].split("_")[0]
    if kind=="pos":
        n_pos+=1; tp+=bool(h)
        if not h: miss.append(p.split("/")[-1])
    else:
        n_neg+=1
        if h: fp+=1; fps.append((p.split("/")[-1],h))
print(f"score={score} thr={thr} pos {tp}/{n_pos} falsos {fp}/{n_neg}"); print("miss",miss); print("fp",fps)
