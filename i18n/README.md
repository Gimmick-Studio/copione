Si modifica `sorgente.txt` (la pagina con i testi in italiano), non `index.html`. Poi, da questa cartella:

    npm install acorn
    node tr.js sorgente.txt && python3 build.py en es fr de pt && mv out.html ../index.html

I testi nuovi si aggiungono a `EX` in `build.py`; `mancano: []` conferma che sono tutti tradotti. A ogni pubblicazione aumentare la versione in `sw.js`.
