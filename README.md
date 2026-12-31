# La pagina del comune

*[Italiano](README.it.md)*

> If data are public, you find them here.

Search for your municipality in Italy and see on one page the public data that can be found, with their source: how much it spends, when plastic is collected, how many schools there are. And also **what is missing** and what we do not know.

The page is in Italian. An independent, non-profit project: it is not the site of any municipality.

## Where the data come from

There are no data of the municipalities in here, only the list of their names. The page asks the sources while you look:

| Source | What it gives |
|---|---|
| [Italian Open Data](https://github.com/italian-open-data/italian-open-data) | Where each dataset is, in what state, and why it is missing ([the file of a municipality](https://github.com/italian-open-data/italian-open-data/blob/main/docs/MUNICIPALITY-FILE.md)) |
| [Cruscotto Italia](https://cruscotto-italia.dati.gov.it/) by AgID, CC BY 4.0 | Many numbers: spending, contracts, PNRR, incomes, fibre |

If Cruscotto Italia does not answer, the page still works and shows the link in place of those numbers. There is no server, and what you search for is not recorded.

## The score

From 0 to 100: the share of the datasets searched for that can be found, from any official body. Every dataset weighs the same. Datasets for which there may be nothing to publish do not count, nor do the two the index does not look for yet in any municipality (C02 and C07).

**It is not a mark for the municipality:** if its site does not answer our programs, the score goes down even when it has published everything. That is why we make no rankings.

## Trying it

```bash
npm start   # serves http://localhost:8000, needs Python 3
npm test    # the tests, needs Node 22
```

| | |
|---|---|
| `js/answers.js` | From the data to the answers and the score: functions only, tested in `test/` |
| `js/app.js` | The search and the page |
| `js/catalog.js` | The short name and the icon of each dataset |
| `data/municipalities.json` | The list for the search, written by `tools/municipalities.py` |

[comuni-in-pixel](https://github.com/italian-open-data/comuni-in-pixel), the same data as a game (each municipality links to it), has its own copy of the score, the catalog and the list: when they change here, they change there.

Code, comments and documentation are in English, with an Italian translation of the documents. What the page shows is in Italian. Names that come from a source, such as `reddito_medio_eur`, stay as the source writes them.

## Licenses

Code: [MIT](LICENSE). Icons: [Lucide](https://lucide.dev), ISC. Font: [Overpass](fonts/LICENSE), OFL. The data stay with their sources, under their licenses.
