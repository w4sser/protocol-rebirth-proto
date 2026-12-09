import subprocess,numpy as np,sys
def rms150(f):
  a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar','44100','-f','f32le','-'],capture_output=True).stdout,np.float32)
  return 20*np.log10(np.sqrt(np.mean(a**2))),20*np.log10(np.abs(a).max())
jobs=[('shoot-carbine.mp3','carbine',.4,-9.3,'bass=g=24:f=85:w=0.9,'),('shoot-smg.mp3','smg',.32,-11.5,'bass=g=12:f=110:w=0.8,'),('shoot-rifle.mp3','rifle',.6,-9.3,''),('shoot-shotgun.mp3','shotgun',.32,-7.0,'acompressor=threshold=0.02:ratio=20:attack=4:release=200:makeup=4,')]
for src,name,L,target,eq in jobs:
  gain=0
  for it in range(5):
    af=f"{eq}atrim=0:{L},afade=t=out:st={L*.6}:d={L*.4},acompressor=threshold=0.08:ratio=6:attack=0.3:release=70:makeup=1,volume={gain}dB,{"asoftclip=type=tanh," if name=="shotgun" else ""}alimiter=limit=0.94:attack=0.5:release=40:level=0"
    subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-ac','1','-ar','44100','-af',af,'-c:a','libvorbis','-q:a','5',f'out/shoot-{name}.ogg'])
    r,p=rms150(f'out/shoot-{name}.ogg')
    if abs(r-target)<.4:break
    gain+=target-r
  subprocess.run(['ffmpeg','-v','error','-y','-i',f'out/shoot-{name}.ogg','-c:a','aac','-b:a','96k',f'out/shoot-{name}.m4a'])
  print(name,f"rms150={r:.1f} peak={p:.1f} gain={gain:.1f}")
