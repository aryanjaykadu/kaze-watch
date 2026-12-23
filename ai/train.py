"""Trains Kaze's character reader and builds the three small models the apps ship.

  ears.onnx    ten seconds of 48 kHz sound  ->  the picture CLAP listens to
  listen.onnx  that picture                 ->  where the song sits in meaning
  read.onnx    "a tired wizard in the rain" ->  music, sound settings, body, hue

listen.onnx is LAION's CLAP audio encoder with its weights stored in 8 bits. read.onnx is MiniLM with a
new head, taught by CLAP's own text encoder and the table in lore.py. Reading a
character this way takes 24 MB on the phone; CLAP's text encoder takes 127 MB
and knows sounds, not characters.

  python train.py <folder with audio_fp32.onnx clap_text.onnx clap_tok.json mini.onnx mini_tok.json> <output folder>
  add --check to measure it on characters it was never taught, without building
"""
import json, math, random, sys, time
from pathlib import Path
import numpy as np, onnx, onnxruntime as ort, torch
from onnx import TensorProto as T, helper as h, numpy_helper as nh
from tokenizers import Tokenizer
import lore

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
random.seed(4); np.random.seed(4); torch.manual_seed(4); torch.set_num_threads(6)
options = ort.SessionOptions(); options.intra_op_num_threads = 6
unit = lambda x: x/np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-9)


def tokens(tok, texts):
    batch = tok.encode_batch(texts)
    return np.array([b.ids for b in batch], np.int64), np.array([b.attention_mask for b in batch], np.int64)


def teacher(musics):
    session = ort.InferenceSession(str(SRC/'clap_text.onnx'), options)
    tok = Tokenizer.from_file(str(SRC/'clap_tok.json')); tok.no_truncation(); tok.enable_padding(pad_id=1, pad_token='<pad>')
    names = {i.name for i in session.get_inputs()}
    out = 0
    for shape in ('{}', 'This is {} music.', 'A song that sounds like {}.'):
        ids, mask = tokens(tok, [shape.format(m) for m in musics])
        rows = [session.run(['text_embeds'], {k: v[i:i+32] for k, v in dict(input_ids=ids, attention_mask=mask).items() if k in names})[0] for i in range(0, len(ids), 32)]
        out = out+unit(np.concatenate(rows))
    return unit(out)


mini = ort.InferenceSession(str(SRC/'mini.onnx'), options)
minitok = Tokenizer.from_file(str(SRC/'mini_tok.json')); minitok.enable_truncation(max_length=48); minitok.enable_padding()


def read(texts):
    rows = []
    for i in range(0, len(texts), 64):
        ids, mask = tokens(minitok, texts[i:i+64])
        state = mini.run(None, dict(input_ids=ids, attention_mask=mask, token_type_ids=np.zeros_like(ids)))[0]
        rows.append(unit((state*mask[..., None]).sum(1)/mask.sum(1, keepdims=True)))
    return np.concatenate(rows).astype(np.float32)


PLAIN = np.array(lore.values('bulk .4 tall .55 eyes .3', lore.BODY))
SHAPES = ['{}', 'a {}', 'the {}', "i'm a {}", 'like a {}', 'play as a {}', 'i want to be a {}', 'music for a {}', 'a {} right now', 'make me a {}']


def target(who=None, mood=None, where=None):
    parts = [(who, 1.), (mood, .5 if who else .9), (where, .5 if who else .9)]
    vector = sum(w*p['vector'] for p, w in parts if p)
    sound = sum(np.array(p['sound']) for p, _ in parts if p)
    body = np.array(who['body']) if who else PLAIN
    if mood: body = body+np.array(mood['body'])
    low = np.array([-1 if k in ('rate', 'treble') else 0 for k in lore.SOUND])
    turn = math.radians(who['hue'] if who else 130)
    return np.concatenate([unit(vector), np.clip(sound, low, 1), np.clip(body, 0, 1), [math.cos(turn), math.sin(turn)]])


def phrase(whos, count, names=None):
    texts, goals = [], []
    pick = lambda row: random.choice(names(row) if names else row['names'])
    for _ in range(count):
        kind = random.random()
        who = random.choice(whos) if kind < .88 else None
        mood = random.choice(lore.mood) if .3 < kind < .72 or .88 < kind < .94 else None
        where = random.choice(lore.where) if .55 < kind < .88 or kind > .94 else None
        words = ' '.join(filter(None, [random.choice(mood['names']) if mood else '', pick(who) if who else '', random.choice(where['names']) if where else '']))
        texts.append(random.choice(SHAPES).format(words) if who else random.choice(['{}', 'feeling {}', 'i am {}', 'music for {}']).format(words))
        goals.append(target(who, mood, where))
    return texts, np.array(goals, np.float32)


V, S, B = 512, len(lore.SOUND), len(lore.BODY)


def fit(whos, names=None):
    texts, goals = phrase(whos, 16000, names)
    x, y = torch.from_numpy(read(texts)), torch.from_numpy(goals)
    net = torch.nn.Sequential(torch.nn.Linear(384, 512), torch.nn.ReLU(), torch.nn.Dropout(.4), torch.nn.Linear(512, V+S+B+2))
    opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=.03)
    start, steps = time.time(), 1300
    for step in range(steps):
        i = torch.randint(len(x), (256,))
        o = net(x[i]+.02*torch.randn(256, 384)); t = y[i]
        loss = 6*(1-torch.cosine_similarity(o[:, :V], t[:, :V])).mean()+2*((o[:, V:]-t[:, V:])**2).mean()
        opt.zero_grad(); loss.backward(); opt.step()
        for g in opt.param_groups: g['lr'] = 2e-3*(1+math.cos(math.pi*step/steps))/2
    print(f'  trained in {time.time()-start:.0f}s, loss {loss.item():.3f}')
    return net.eval()


def judge(net, texts, goals, label, bank):
    with torch.no_grad(): o = net(torch.from_numpy(read(texts))).numpy()
    v = unit(o[:, :V]); cos = (v*goals[:, :V]).sum(1).mean()
    mid = bank.mean(0); want = (unit(goals[:, :V]-mid)@unit(bank-mid).T).argmax(1); got = unit(v-mid)@unit(bank-mid).T
    top3 = np.mean([w in np.argsort(-g)[:3] for w, g in zip(want, got)])
    err = np.abs(o[:, V:V+S]-goals[:, V:V+S]).mean(); base = np.abs(goals[:, V:V+S]).mean()
    body = np.abs(o[:, V+S:V+S+B]-goals[:, V+S:V+S+B]).mean()
    print(f'  {label:34s} music cos {cos:.3f} | same form in top 3 {top3:.0%} | sound error {err:.3f} (all zeros: {base:.3f}) | body error {body:.3f}')
    return top3


def build_reader(net):
    model = onnx.load(SRC/'mini.onnx'); g = model.graph
    opset = next(o.version for o in model.opset_import if o.domain in ('', 'ai.onnx'))
    state = g.output[0].name
    w = [p.detach().numpy().astype(np.float32) for p in (net[0].weight, net[0].bias, net[3].weight, net[3].bias)]
    def c(name, value):
        g.initializer.append(nh.from_array(np.array(value), 'k_'+name))
        return 'k_'+name

    n = lambda op, i, o, **k: g.node.append(h.make_node(op, i, [o] if isinstance(o, str) else o, name='k_'+op+'_'+(o if isinstance(o, str) else o[0]), **k))
    ax = lambda name, axis: ([c(name, np.array([axis], np.int64))], {}) if opset >= 13 else ([], dict(axes=[axis]))
    n('Cast', ['attention_mask'], 'k_m0', to=T.FLOAT)
    a, k = ax('a2', 2); n('Unsqueeze', ['k_m0']+a, 'k_m', **k)
    n('Mul', [state, 'k_m'], 'k_x')
    a, k = ax('a1', 1); n('ReduceSum', ['k_x']+a, 'k_sum', keepdims=0, **k)
    n('ReduceL2', ['k_sum'], 'k_len', axes=[1], keepdims=1) if opset < 18 else n('ReduceL2', ['k_sum', c('a1b', np.array([1], np.int64))], 'k_len', keepdims=1)
    n('Div', ['k_sum', 'k_len'], 'k_u')
    n('MatMul', ['k_u', c('w1', w[0].T)], 'k_h1'); n('Add', ['k_h1', c('b1', w[1])], 'k_h2'); n('Relu', ['k_h2'], 'k_h3')
    n('MatMul', ['k_h3', c('w2', w[2].T)], 'k_o1'); n('Add', ['k_o1', c('b2', w[3])], 'k_o2')
    sizes = [V, S, B, 2]
    if opset >= 13: n('Split', ['k_o2', c('sizes', np.array(sizes, np.int64))], ['music', 'sound', 'body', 'hue'], axis=1)
    else: n('Split', ['k_o2'], ['music', 'sound', 'body', 'hue'], axis=1, split=sizes)
    del g.output[:]
    g.output.extend(h.make_tensor_value_info(o, T.FLOAT, [None, s]) for o, s in zip(('music', 'sound', 'body', 'hue'), sizes))
    onnx.save(model, OUT/'read.onnx')


def build_ears():
    """Slaney mel filters and a decibel scale, matching CLAP's own preparation step."""
    mel = lambda f: np.where(f < 1000, f*3/200, 15+np.log(np.maximum(f, 1e-9)/1000)*27/np.log(6.4))
    hz = lambda m: np.where(m < 15, m*200/3, 1000*np.exp((m-15)*np.log(6.4)/27))
    edge = hz(np.linspace(mel(np.array(50.)), mel(np.array(14000.)), 66)); bins = np.linspace(0, 24000, 513)
    up = (bins[:, None]-edge[:-2])/(edge[1:-1]-edge[:-2]); down = (edge[2:]-bins[:, None])/(edge[2:]-edge[1:-1])
    bank = np.maximum(0, np.minimum(up, down))*2/(edge[2:]-edge[:-2])
    window = .5-.5*np.cos(2*np.pi*np.arange(1024)/1024)
    k = [nh.from_array(v, n) for n, v in dict(pads=np.array([0, 512, 0, 512], np.int64), step=np.array(480, np.int64), window=window.astype(np.float32), length=np.array(1024, np.int64),
         last=np.array([2], np.int64), bank=bank.astype(np.float32), floor=np.array(1e-10, np.float32), db=np.array(10/np.log(10), np.float32), one=np.array([1], np.int64), sq=np.array([3], np.int64)).items()]
    N = h.make_node
    nodes = [N('Pad', ['pcm', 'pads'], ['p'], mode='reflect'), N('Unsqueeze', ['p', 'last'], ['p3']), N('STFT', ['p3', 'step', 'window', 'length'], ['f'], onesided=1),
             N('Mul', ['f', 'f'], ['ff']), N('ReduceSum', ['ff', 'sq'], ['power'], keepdims=0), N('MatMul', ['power', 'bank'], ['m']),
             N('Max', ['m', 'floor'], ['m1']), N('Log', ['m1'], ['l']), N('Mul', ['l', 'db'], ['d']), N('Unsqueeze', ['d', 'one'], ['picture'])]
    g = h.make_graph(nodes, 'ears', [h.make_tensor_value_info('pcm', T.FLOAT, [1, 480000])], [h.make_tensor_value_info('picture', T.FLOAT, [1, 1, 1001, 64])], k)
    m = h.make_model(g, opset_imports=[h.make_opsetid('', 17)], ir_version=8); onnx.checker.check_model(m); onnx.save(m, OUT/'ears.onnx')


def build_listener():
    """Stores CLAP's weights as 8-bit numbers and lets the phone expand them once, at load.
    The usual quantised export is as small, but its arithmetic runs about three times slower."""
    model = onnx.load(SRC/'audio_fp32.onnx'); g = model.graph; keep, extra = [], []
    for w in g.initializer:
        a = nh.to_array(w)
        if a.dtype != np.float32 or a.ndim < 2 or a.size < 4096: keep.append(w); continue
        scale = np.maximum(np.abs(a).max(axis=tuple(range(1, a.ndim)) if a.ndim > 2 else 0, keepdims=True), 1e-9)/127
        keep += [nh.from_array(np.round(a/scale).astype(np.int8), w.name+'_8'), nh.from_array(scale.astype(np.float32), w.name+'_s')]
        extra += [h.make_node('Cast', [w.name+'_8'], [w.name+'_f'], to=T.FLOAT), h.make_node('Mul', [w.name+'_f', w.name+'_s'], [w.name])]
    nodes = list(g.node)
    del g.initializer[:]; del g.node[:]
    g.initializer.extend(keep); g.node.extend(extra+nodes)
    onnx.save(model, OUT/'listen.onnx')


t0 = time.time()
rows = lore.who+lore.where+lore.mood
for row, v in zip(rows, teacher([r['music'] for r in rows])): row['vector'] = v
forms = teacher([f['music'] for f in lore.FORMS])
print(f'CLAP described {len(rows)+10} kinds of music in {time.time()-t0:.0f}s')

if '--check' in sys.argv:
    print('Held-out check')
    unseen = lore.who[3::8]; known = [w for w in lore.who if w not in unseen]
    net = fit(known, names=lambda r: r['names'][:-1] or r['names'])
    judge(net, *phrase(known, 600, lambda r: r['names'][:-1] or r['names']), 'seen words', forms)
    wording = judge(net, *phrase([w for w in known if len(w['names']) > 1], 600, lambda r: r['names'][-1:]), 'known character, new word', forms)
    stranger = judge(net, *phrase(unseen, 600), 'character never seen', forms)
    print('  guessing would be 30%')
    sys.exit()

print('Final model, all characters')
net = fit(lore.who); build_reader(net); build_ears()
build_listener()

# The dial's ten forms, and a few words the player uses to say what it heard.
HEARD = ['piano', 'acoustic guitar', 'electric guitar', 'strings', 'synthesizer', 'drums', 'heavy bass', 'singing', 'rap', 'choir', 'flute', 'brass', 'bells', 'violin', 'chiptune',
         'calm', 'sad', 'happy', 'dark', 'dreamy', 'aggressive', 'romantic', 'epic', 'funky', 'tense', 'fast', 'slow', 'electronic', 'rock', 'jazz', 'hip hop', 'classical', 'folk', 'ambient', 'techno', 'lo-fi']
heard = teacher(HEARD)
centre = unit(np.concatenate([np.stack([r['vector'] for r in rows]), forms, heard])).mean(0)
short = lambda a: [round(float(v), 4) for v in a]
spec = dict(sound=lore.SOUND, body=lore.BODY, centre=short(centre),
            forms=[dict(id=f['id'], name=f['name'], line=f['line'], hue=f['hue'], sound=lore.values(f['sound'], lore.SOUND), body=lore.values(f['body'], lore.BODY), music=short(v)) for f, v in zip(lore.FORMS, forms)],
            heard=[dict(word=w, music=short(v)) for w, v in zip(HEARD, heard)])
(OUT/'forms.json').write_text(json.dumps(spec, separators=(',', ':')))
(OUT/'words.json').write_text(json.dumps(list(json.loads((SRC/'mini_tok.json').read_text(encoding='utf8'))['model']['vocab']), ensure_ascii=False, separators=(',', ':')), encoding='utf8')
print({p.name: f'{p.stat().st_size/1e6:.1f} MB' for p in sorted(OUT.iterdir())}, f'{time.time()-t0:.0f}s')
