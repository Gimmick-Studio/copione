# DefiniDraft

App web installabile (PWA) per scrivere sceneggiature, per uso personale. Funziona offline e salva tutto nel browser del dispositivo.

- Editor con formattazione automatica: scena, azione, personaggio, parentetica, dialogo, transizione, inquadratura, centrato, testo cantato, nota
- Suggerimenti per personaggi, luoghi, momenti del giorno e transizioni
- Scaletta a schede con colori, sinossi per scena e riordino
- Soggetto: logline, sinossi, trattamento, appunti
- Schede personaggi e luoghi con foto
- Frontespizio, statistiche, cerca e sostituisci, annulla/ripeti
- Esporta PDF, Fountain, Final Draft (.fdx), testo; importa Fountain, FDX, backup JSON
- Backup automatici e cestino
- Copioni personali salvati nel Google Drive di chi scrive (permesso `drive.file`); progetti condivisi con link, cifrati nel browser e conservati su Cloudflare D1; un link per persona, con nome e permesso (modifica, solo note, sola lettura) controllati dal server, che si cambiano o si tolgono uno per uno
- Italiano, inglese, spagnolo, francese, tedesco e portoghese: segue la lingua del dispositivo, o quella scelta nelle Impostazioni. Il testo italiano in `_t('…')` è la chiave dei dizionari in `lang/`; se manca una traduzione resta l'italiano

## Pubblicazione su Cloudflare Pages

- Nessun build: comando `exit 0`, cartella di output `/`. Il server è in `functions/api`.
- Database D1 collegato con il nome `DB` (la tabella si crea da sola; quando si avvicina a 500 MB aggiungere `DB2`, poi `DB3`...).
- Variabile `GOOGLE_CLIENT_ID`; segreti `GOOGLE_CLIENT_SECRET` e `SEAL_KEY` (almeno 32 caratteri casuali).
- Credenziali Google: tipo Applicazione web, URI di reindirizzamento `https://INDIRIZZO/` con la barra finale, API Google Drive attiva, app in produzione.
