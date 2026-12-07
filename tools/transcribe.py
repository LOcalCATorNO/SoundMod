"""Generate an enhanced LRC from a local audio file. No network upload."""
import argparse
from pathlib import Path

def timestamp(t):
    n = max(0, round(t * 100))
    return f'{n//6000:02d}:{n//100%60:02d}.{n%100:02d}'

def to_lrc(segments):
    result = []
    for seg in segments:
        words = [w for w in (seg.words or []) if w.word.strip() and w.start is not None and w.end is not None]
        if not words:
            continue
        chunks=[]; chunk=[]
        for w in words:
            if chunk and (len(chunk)>=9 or w.start-chunk[-1].end>1.3):
                chunks.append(chunk); chunk=[]
            chunk.append(w)
        if chunk: chunks.append(chunk)
        for group in chunks:
            content=''
            for i,w in enumerate(group):
                if i and not w.word.startswith(' '): content+=' '
                content+=f'<{timestamp(w.start)}>{w.word}'
            result.append(f'[{timestamp(group[0].start)}]'+content+f'<{timestamp(group[-1].end)}>')
    return '\n'.join(result)+'\n'

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('audio', type=Path)
    parser.add_argument('--model',default='small')
    parser.add_argument('--language',default=None)
    parser.add_argument('--device',choices=['cpu','cuda'],default='cpu')
    parser.add_argument('--output',type=Path)
    args=parser.parse_args()
    if not args.audio.is_file(): parser.error('Audio file not found')
    from faster_whisper import WhisperModel
    model=WhisperModel(args.model,device=args.device,compute_type='int8' if args.device=='cpu' else 'float16')
    segments,info=model.transcribe(str(args.audio),language=args.language,word_timestamps=True,condition_on_previous_text=False,beam_size=5)
    out=args.output or args.audio.with_suffix('.lrc')
    data=to_lrc(segments)
    if not data.strip(): raise SystemExit('No vocals recognized; no file written')
    out.write_text(data,encoding='utf-8')
    print(f'Saved {out} | language: {info.language}. Timing and words require review.')
if __name__=='__main__': main()
