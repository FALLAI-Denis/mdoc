Distribuído por [lunr](https://lunrjs.com/)

#### Caracteres curinga
- **`foo*`** - palavras que começam com `foo` 
- **`*oo`** - palavras terminadas em `oo`

#### Presença do termo
* **`foo bar`** - seja `foo` ou `bar`
* **`+foo bar`** - `foo` deve estar presente, `bar` opcional
* **`foo -bar`** - `foo` opcional `bar` não deve estar presente

#### Correspondências aproximadas
* **`foo~1`** - palavras em uma relação de modificação `foo`, como `boo`

#### Zonas
* **`title:test`** - busca por `test` apenas nos títulos dos documentos