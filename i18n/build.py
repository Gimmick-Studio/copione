import json,re,sys
EX={'Annulla|undo':dict(en='Undo',es='Deshacer',fr='Annuler',de='Rückgängig',pt='Desfazer'),
'DefiniDraft è gratuito. Se ti è utile, puoi sostenerlo.':dict(en='DefiniDraft is free. If you find it useful, you can support it.',es='DefiniDraft es gratis. Si te resulta útil, puedes apoyarlo.',fr='DefiniDraft est gratuit. S’il vous est utile, vous pouvez le soutenir.',de='DefiniDraft ist kostenlos. Wenn es dir hilft, kannst du es unterstützen.',pt='O DefiniDraft é gratuito. Se for útil para você, pode apoiá-lo.'),
'Offrimi un caffè su Ko-fi':dict(en='Buy me a coffee on Ko-fi',es='Invítame a un café en Ko-fi',fr='Offrez-moi un café sur Ko-fi',de='Spendier mir einen Kaffee auf Ko-fi',pt='Me pague um café no Ko-fi'),
'Cambia Drive':dict(en='Change Drive',es='Cambiar Drive',fr='Changer de Drive',de='Drive wechseln',pt='Trocar de Drive'),
'Ho un vecchio codice':dict(en='I have an old code',es='Tengo un código antiguo',fr='J’ai un ancien code',de='Ich habe einen alten Code',pt='Tenho um código antigo'),
'Privacy':dict(en='Privacy',es='Privacidad',fr='Confidentialité',de='Datenschutz',pt='Privacidade'),
'DefiniDraft vede solo i file che crea lui, non il resto del tuo Drive.':dict(en='DefiniDraft only sees the files it creates, not the rest of your Drive.',es='DefiniDraft solo ve los archivos que crea, no el resto de tu Drive.',fr='DefiniDraft ne voit que les fichiers qu’il crée, pas le reste de votre Drive.',de='DefiniDraft sieht nur die Dateien, die es selbst erstellt, nicht den Rest deines Drive.',pt='O DefiniDraft só vê os arquivos que ele cria, não o resto do seu Drive.')}
it=[l for l in open('it.txt',encoding='utf8').read().split('\n') if l]
def load(L):
    out={};n=1
    for l in open(L+'.txt',encoding='utf8').read().split('\n'):
        if not l: continue
        if l.startswith('##'):
            k=int(l[2:])
            if k!=n and not(k==96 and n==95): print(L,'DISALLINEATO: atteso',n,'trovato',k)
            n=k;continue
        out[n]=l;n+=1
    return out,n-1
ok=True
for L in sys.argv[1:]:
    d,n=load(L);R={}
    if n!=643: print(L,'righe',n);ok=False
    for i,k in enumerate(it,1):
        if i==95: continue
        v=d.get(i)
        if v is None: ok=False;continue
        f=lambda s:(sorted(re.findall(r'\{\d\}|\$1',s)),sorted(re.findall(r'<[^>]+>',s)))
        if f(k)!=f(v) or '"' in re.sub('<[^>]+>','',v) or ('((' in k)!=('((' in v) or re.search('[:…?]$',k) and not re.search('[:…?]$',v): print(L,i,k,'=>',v)
        R[k]=v
    for k,v in EX.items(): R[k]=v[L]
    open('../lang/'+L+'.js','w',encoding='utf8').write('window.LX='+json.dumps(R,ensure_ascii=False,separators=(',\n',':'))+';\n')
used=[l.split('|',1)[1].replace('\\n','\n') for l in open('msgs.txt',encoding='utf8').read().split('\n') if '|' in l]
print('mancano:',[k for k in used if k not in R]);print('fatto',ok)
