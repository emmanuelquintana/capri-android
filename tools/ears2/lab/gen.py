import wave, sys
from piper import PiperVoice
pos = ["Oye Capri","Hey Capri","Hola Capri","Capri","Oye, Capri, qué hora es","Capri, abre YouTube","Oye Capri, pon música","Hey Capri, sube el volumen"]
neg = ["Oye Pedro, ven acá","Hola, cómo estás hoy","El capricho de la niña","Oye, necesito un café","Voy a comprar una cápsula","Cabrera llegó tarde","La isla de Capri es bonita en verano","Mañana tengo una reunión importante","Pon la tele por favor","Qué hora es","Abre el navegador","Oye mamá, dónde está mi cargador","Hay que comprar pan y leche","Ricardo dijo que vendría","Hola amigo, hace mucho que no hablamos"]
for vname in ["es_MX-claude-high","es_ES-davefx-medium","es_AR-daniela-high"]:
    v = PiperVoice.load(f"/tmp/tts/{vname}.onnx")
    for kind,lst in (("pos",pos),("neg",neg)):
        for i,t in enumerate(lst):
            with wave.open(f"/tmp/wavs/{kind}_{vname}_{i}.wav","wb") as w:
                v.synthesize_wav(t,w)
print("ok")
