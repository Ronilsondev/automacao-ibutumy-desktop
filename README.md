# Automação Ibutumy Desktop

Aplicação desktop para auxiliar e automatizar processos acadêmicos no portal Ibutumy, com foco no lançamento de notas, organização de planilhas e segurança das informações.

Desenvolvida com **Rust, Tauri, React, TypeScript e Python**, a aplicação combina uma interface moderna com automação de navegador.

> Projeto em desenvolvimento.

---

## Sobre o projeto

O Automação Ibutumy Desktop nasceu da necessidade de tornar mais eficiente o processo de lançamento de notas no portal Ibutumy, reduzindo tarefas repetitivas e minimizando erros durante o trabalho docente.

A proposta é oferecer uma aplicação desktop que permita importar planilhas de estudantes, validar informações acadêmicas, preparar operações e executar processos automatizados de maneira controlada.

A aplicação utiliza Rust para as operações internas, React e TypeScript para a interface e Python com Playwright para a automação do navegador.

## Tecnologias utilizadas

| Tecnologia | Finalidade |
|---|---|
| Rust | Lógica principal e operações internas |
| Tauri 2 | Aplicação desktop |
| React | Interface de usuário |
| TypeScript | Tipagem e organização do frontend |
| Tailwind CSS | Estilização da interface |
| Python | Worker de automação |
| Playwright | Automação do navegador |
| Calamine | Leitura de planilhas Excel |
| Keyring | Armazenamento seguro de credenciais |

## Arquitetura

O projeto utiliza uma arquitetura híbrida, separando a interface, a lógica de negócio e a automação do navegador.

```text
automacao-ibutumy/
│
├── automation-worker/
│   ├── ibutumy_worker.py
│   └── tests/
│       └── test_worker.py
│
├── src/
│   ├── components/
│   ├── layouts/
│   ├── pages/
│   └── types/
│
├── src-tauri/
│   └── src/
│       ├── automation/
│       ├── excel/
│       ├── credentials.rs
│       ├── lib.rs
│       └── main.rs
│
├── public/
├── package.json
└── README.md
```

### Responsabilidades

- **Frontend:** interface, navegação, importação de planilhas e apresentação dos resultados.
- **Rust:** processamento interno, validação, gerenciamento de credenciais e comunicação com o worker.
- **Python:** automação do navegador utilizando Playwright.
- **Tauri:** integração entre a interface e os recursos do sistema operacional.

## Funcionalidades implementadas

- Interface desktop com identidade visual inspirada no Linear.
- Navegação entre módulos da aplicação.
- Importação de várias planilhas Excel (`nota_100.xlsx`, `nota_101.xlsx`...).
- Identificação da turma pelo nome do arquivo e bloqueio de planilhas inválidas.
- Leitura e validação de matrícula, nome, nota, duplicidades e intervalos.
- Preparação simultânea de várias turmas e de AV1/AV2.
- Sessão persistente do Playwright mantida entre as avaliações.
- Login único por execução, com seleção de unidade quando necessária.
- Navegação automatizada até o lançamento de notas.
- Conferência de matrícula e nome de todos os alunos antes de preencher.
- Preenchimento do relatório/conteúdo avaliado.
- Confirmação humana individual antes de salvar cada avaliação.
- Bloqueio total do salvamento quando há divergência de matrícula ou nome.
- Relatório final com turmas, avaliações, alunos e ocorrências.
- Diagnóstico do ambiente Python e Playwright.
- Armazenamento de credenciais utilizando o gerenciador seguro do sistema operacional.

## Em desenvolvimento

- Histórico permanente de operações entre sessões da aplicação.
- Empacotamento do worker Python e do Chromium para distribuição.
- Melhorias de acessibilidade e responsividade da interface.

## Testes

```bash
cd src-tauri
cargo fmt --check
cargo check
cargo test

cd ..
npm run build
.venv/bin/python -m unittest discover -s automation-worker/tests -v
```

## Segurança

A segurança das informações é uma prioridade do projeto.

- As credenciais não são armazenadas diretamente no código-fonte.
- O armazenamento utiliza o gerenciador de credenciais do sistema operacional.
- Planilhas escolares e bancos de dados locais não são versionados.
- A automação deve conferir a identificação dos estudantes antes de preencher informações.
- Operações de gravação exigem confirmação humana.

A aplicação não deve contornar mecanismos de segurança, CAPTCHA ou autenticação adicional do portal.

## Requisitos para desenvolvimento

- Linux ou outro sistema compatível com Tauri 2.
- Node.js e npm.
- Rust e Cargo.
- Python 3.
- Dependências de desenvolvimento do Tauri.
- Chromium instalado pelo Playwright.

## Instalação

Clone o repositório:

```bash
git clone https://github.com/SEU_USUARIO/automacao-ibutumy-desktop.git

cd automacao-ibutumy-desktop
```

Instale as dependências do frontend:

```bash
npm install
```

Crie o ambiente virtual Python:

```bash
python -m venv .venv
```

Ative o ambiente:

```bash
source .venv/bin/activate
```

Instale o Playwright:

```bash
pip install playwright
```

Instale o Chromium:

```bash
python -m playwright install chromium
```

Execute a aplicação em modo de desenvolvimento:

```bash
npm run tauri dev
```

> As dependências do sistema necessárias para compilar aplicações Tauri devem estar instaladas previamente. As credenciais do portal devem ser cadastradas localmente nas configurações da aplicação.

## Desenvolvimento

O projeto utiliza Git para controle de versão e GitHub para hospedagem do código-fonte.

Atualizar o projeto:

```bash
git pull
```

Registrar alterações:

```bash
git add .
git commit -m "descrição das alterações"
git push
```

## Estado do projeto

O fluxo completo de lançamento de notas está integrado: importação de várias
turmas, configuração de AV1/AV2, sessão persistente do Playwright, validação por
matrícula e nome, preenchimento de notas e relatório, confirmação individual de
salvamento e relatório final da execução.

Antes de usar em produção, recomenda-se validar manualmente o fluxo no portal
com uma turma de teste, conferindo seletores, unidades e o comportamento do
portal após o salvamento.

---

**Automação Ibutumy Desktop**

Desenvolvido para tornar processos acadêmicos mais eficientes, seguros e organizados.
