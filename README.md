# La pagina del comune

> Se un dato è pubblico, lo trovi qui.

Cerchi il tuo comune e vedi in una pagina i dati pubblici che si trovano, con la fonte: quanto spende, quando passa la plastica, quante scuole ci sono. E anche **che cosa manca** e che cosa non sappiamo.

Un progetto indipendente e senza scopo di lucro. Non è il sito di nessun comune.

## Da dove vengono i dati

Qui dentro non c'è nessun dato dei comuni, solo l'elenco dei loro nomi. La pagina li chiede alle fonti mentre la guardi:

| Fonte | Che cosa dà |
|---|---|
| [Italian Open Data](https://github.com/italian-open-data/italian-open-data) | Dove sta ogni dato, in che stato è, e perché manca ([il file di un comune](https://github.com/italian-open-data/italian-open-data/blob/main/docs/it/FILE-DEL-COMUNE.md)) |
| [Cruscotto Italia](https://cruscotto-italia.dati.gov.it/) di AgID, CC BY 4.0 | Molti numeri: spesa, contratti, PNRR, redditi, fibra |

Se Cruscotto Italia non risponde, la pagina funziona lo stesso e al posto di quei numeri mette il link. Non c'è nessun server e non si registra che cosa cerchi.

## Il punteggio

Da 0 a 100: la parte dei dati cercati che si trova, da qualunque ente ufficiale. Ogni dato pesa uguale. Non contano i dati per cui forse non c'è nulla da pubblicare, né i due che l'indice non cerca ancora per nessuno (C02 e C07).

**Non è un voto al comune:** se il suo sito non risponde ai nostri programmi, il punteggio scende anche quando ha pubblicato tutto. Per questo non facciamo classifiche.

## Provarla

```bash
npm start   # apre http://localhost:8000, serve Python 3
npm test    # le prove, serve Node 22
```

| | |
|---|---|
| `js/risposte.js` | Dai dati alle risposte e al punteggio: solo funzioni, provate in `test/` |
| `js/app.js` | La ricerca e la pagina |
| `js/catalogo.js` | Il nome breve e l'icona di ogni dato |
| `dati/comuni.json` | L'elenco per la ricerca, scritto da `strumenti/comuni.py` |

## Licenze

Codice: [MIT](LICENSE). Icone: [Lucide](https://lucide.dev), ISC. Carattere: [Overpass](font/LICENSE), OFL. I dati restano delle loro fonti, con le loro licenze.
