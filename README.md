# Duelo Literario

Jogo web de perguntas e respostas para leitura literaria no ensino medio, feito com HTML, CSS e JavaScript puro.

## Como usar

1. Abra a pasta do projeto.
2. Rode um servidor local na pasta para permitir o carregamento de `questions.json`.
3. Acesse `http://127.0.0.1:4173`.

Com o Python embutido do Codex neste computador:

```powershell
& 'C:\Users\eigui\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' -m http.server 4173 --bind 127.0.0.1
```

## Dinamica

- O cadastro aceita apenas 2, 4 ou 6 equipes.
- Cada rodada coloca uma dupla em jogo: equipes 1 x 2, depois 3 x 4, depois 5 x 6, e o ciclo recomeça.
- O professor clica na alternativa escolhida por cada equipe durante o tempo da rodada.
- Quando o tempo acaba, o jogo revela a resposta correta, marca acertos/erros, mostra a explicacao e atribui a pontuacao automaticamente.

## Atalhos

- `N`: iniciar nova rodada
- `F`: finalizar partida
- `R`: resetar

## Banco de perguntas

O arquivo `questions.json` traz 50 perguntas iniciais. O professor tambem pode carregar outro JSON pela interface, desde que use a estrutura:

```json
{
  "temas": ["Romantismo"],
  "perguntas": [
    {
      "id": 1,
      "tema": "Romantismo",
      "nivel": "facil",
      "pergunta": "Quem escreveu Iracema?",
      "alternativas": ["Machado de Assis", "Jose de Alencar"],
      "resposta_correta": 1,
      "explicacao": "Jose de Alencar e o autor do romance."
    }
  ]
}
```
