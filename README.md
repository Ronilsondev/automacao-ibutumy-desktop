# Automação Ibutumy Desktop

Aplicativo desktop desenvolvido por mim para automatizar o lançamento de notas no sistema **Ibutumy/IEMA**.

Criei este projeto para facilitar o trabalho de lançamento de notas, reduzir tarefas repetitivas e tornar o processo mais organizado e seguro. A aplicação permite importar planilhas Excel, conferir os dados dos estudantes, configurar avaliações e executar a automação diretamente pela interface gráfica.

O projeto utiliza **Tauri, Rust, React, TypeScript e Python**, integrando tecnologias modernas de desenvolvimento desktop com automação de navegadores.

---

## 1. Sobre o projeto

O Automação Ibutumy Desktop nasceu da necessidade de simplificar o lançamento de notas no Ibutumy.

Em vez de realizar manualmente o preenchimento das notas de cada estudante, utilizo uma interface desktop para organizar as planilhas e executar o processo de automação.

Meu objetivo é oferecer uma ferramenta que:

- Leia planilhas Excel com os dados dos estudantes.
- Identifique as turmas a partir da nomenclatura das planilhas.
- Valide matrículas e nomes antes do preenchimento.
- Organize avaliações AV1 e AV2.
- Permita selecionar componente curricular e período.
- Automatize o preenchimento das notas no Ibutumy.
- Preencha as informações do relatório da avaliação.
- Acompanhe a execução e apresente mensagens de status.
- Evite repetir operações quando o resultado de uma execução for incerto.

O aplicativo não substitui a conferência do professor. A responsabilidade pela revisão das informações e pela confirmação dos lançamentos continua sendo minha.

## 2. Tecnologias utilizadas

Utilizei diferentes tecnologias, cada uma responsável por uma parte da aplicação.

### Sistema operacional e ambiente de desenvolvimento

**BigLinux — GNU/Linux**

Utilizo o BigLinux como meu ambiente principal de desenvolvimento. É uma distribuição GNU/Linux baseada no ecossistema Arch Linux, com ambiente gráfico KDE Plasma.

O desenvolvimento e os testes do aplicativo foram realizados nesse ambiente.

Principais características do meu ambiente:

- BigLinux.
- GNU/Linux.
- KDE Plasma.
- Wayland.
- Gerenciador de pacotes Pacman.
- Terminal Zsh.
- Git para controle de versão.

### Tauri 2

Utilizo o Tauri para transformar a aplicação web em um programa desktop.

O Tauri integra a interface desenvolvida com tecnologias web aos recursos nativos do sistema operacional.

É responsável por:

- Inicializar a aplicação desktop.
- Integrar a interface React com o backend Rust.
- Executar comandos nativos.
- Acessar arquivos do computador.
- Integrar recursos de armazenamento seguro.

### Rust

Utilizo Rust no backend da aplicação.

Ele é responsável por operações que precisam ser executadas de maneira eficiente e segura, como:

- Comunicação entre a interface e o worker Python.
- Leitura e interpretação de planilhas.
- Preparação e validação dos dados.
- Gerenciamento das operações de automação.
- Armazenamento seguro das credenciais.

### React

Utilizo React para construir a interface gráfica do aplicativo.

A aplicação é organizada em componentes e páginas, facilitando a manutenção e a evolução da interface.

### TypeScript

Utilizo TypeScript para adicionar tipagem estática ao código JavaScript.

Isso ajuda a identificar erros durante o desenvolvimento e organizar os dados compartilhados entre os componentes.

### Vite

Utilizo Vite como ferramenta de desenvolvimento e compilação da interface.

Ele fornece um ambiente rápido para desenvolvimento e geração dos arquivos de produção.

### Tailwind CSS

Utilizo Tailwind CSS para estilizar a interface.

Com ele, consigo manter uma identidade visual consistente e desenvolver componentes com mais agilidade.

### Lucide React

Utilizo Lucide React para disponibilizar os ícones da interface.

### Python

Utilizo Python no worker responsável pela automação do navegador.

A comunicação entre Rust e Python permite separar a interface desktop da lógica de interação com o portal.

### Playwright

Utilizo Playwright para controlar o navegador e automatizar as operações no Ibutumy.

Ele é responsável por:

- Abrir o navegador Chromium.
- Acessar o portal.
- Realizar a autenticação.
- Navegar pelas páginas e diários.
- Localizar os campos de notas.
- Preencher os dados das avaliações.
- Acessar a aba de relatório.
- Executar as operações de finalização.
- Verificar mensagens e resultados apresentados pelo portal.

### Chromium

Utilizo Chromium como navegador controlado pelo Playwright.

### Calamine

Utilizo a biblioteca Calamine, em Rust, para leitura de arquivos Excel.

Ela permite interpretar as planilhas e disponibilizar os dados para validação e apresentação na interface.

### Keyring

Utilizo o armazenamento seguro de credenciais do sistema operacional para guardar os dados de acesso ao Ibutumy.

Assim, não preciso manter CPF, matrícula ou senha diretamente no código-fonte ou em arquivos de configuração do projeto.

### Serde

Utilizo Serde para serialização e desserialização de dados em Rust, especialmente na comunicação entre os componentes da aplicação.

### Ferramentas complementares

Também utilizo:

- Cargo: gerenciamento de dependências e compilação Rust.
- npm: gerenciamento de dependências JavaScript.
- Git: controle de versão.
- GitHub: hospedagem do código-fonte.
- Python unittest: execução dos testes automatizados.

---

## 3. Arquitetura da aplicação

Organizei o projeto em três partes principais:

1. Interface desktop.
2. Backend nativo.
3. Worker de automação.

O funcionamento geral é:

```text
                 APLICATIVO DESKTOP
                         |
                         v
                React + TypeScript
                         |
                         v
                    Tauri 2
                         |
                         v
                       Rust
                  /          \
                 v            v
          Leitura Excel    Worker Python
          (Calamine)           |
                               v
                           Playwright
                               |
                               v
                            Chromium
                               |
                               v
                         Portal Ibutumy
```

Essa arquitetura permite manter a interface independente da lógica de automação e facilita a manutenção do projeto.

---

## 4. Funcionalidades

### Planilhas

Na seção Planilhas, consigo:

- Importar arquivos Excel.
- Visualizar os dados encontrados.
- Conferir a identificação das turmas.
- Visualizar os estudantes e suas notas.
- Identificar problemas de estrutura ou dados.
- Conferir as informações antes de iniciar a automação.

### Automação

Na seção Automação, posso:

- Configurar a disciplina.
- Selecionar o período letivo.
- Configurar a data da avaliação.
- Selecionar AV1 ou AV2.
- Informar o conteúdo avaliado.
- Selecionar as turmas.
- Iniciar o processamento.
- Acompanhar o andamento da execução.
- Interromper o processamento quando necessário.

### Configurações

Na seção Configurações, posso gerenciar as credenciais utilizadas para acessar o Ibutumy e verificar informações relacionadas ao ambiente de automação.

### Histórico

A seção Histórico permite acompanhar as informações das operações disponibilizadas pela aplicação.

### Diagnósticos

A aplicação também possui recursos para verificar o ambiente de execução, a comunicação com o worker, o navegador e a conexão com o portal.

---

## 5. Preparando meu computador com BigLinux

Antes de executar o projeto pela primeira vez, preciso preparar o ambiente Linux.

Os procedimentos abaixo são voltados ao BigLinux.

### 5.1. Atualizar o sistema

Primeiro, atualizo os pacotes:

```bash
sudo pacman -Syu
```

### 5.2. Instalar as dependências do sistema

Como utilizo Tauri 2, preciso instalar as bibliotecas necessárias para compilar e executar aplicações desktop no Linux.

```bash
sudo pacman -S --needed \
  base-devel \
  curl \
  wget \
  file \
  openssl \
  webkit2gtk-4.1 \
  libxdo \
  librsvg \
  patchelf
```

Essas dependências fornecem os recursos necessários para a compilação Rust, integração com o ambiente gráfico e execução da aplicação Tauri.

### 5.3. Instalar Node.js e npm

Utilizo Node.js para executar as ferramentas do frontend e npm para gerenciar as dependências.

```bash
sudo pacman -S --needed nodejs npm
```

Verifico as versões:

```bash
node --version
npm --version
```

### 5.4. Instalar Python

O worker de automação utiliza Python.

```bash
sudo pacman -S --needed python python-pip
```

Verifico a instalação:

```bash
python --version
pip --version
```

### 5.5. Instalar Rust

Utilizo Rust no backend do Tauri.

A instalação pode ser realizada pelo rustup:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

Após a instalação, carrego as configurações do ambiente:

```bash
source "$HOME/.cargo/env"
```

Configuro a versão estável:

```bash
rustup default stable
```

Verifico as ferramentas:

```bash
rustc --version
cargo --version
```

### 5.6. Instalar Git

Utilizo Git para obter o código-fonte e controlar as versões do projeto.

```bash
sudo pacman -S --needed git
```

Verifico:

```bash
git --version
```

### 5.7. Conferir o ambiente

Antes de continuar, verifico se as principais ferramentas estão disponíveis:

```bash
node --version
npm --version
python --version
rustc --version
cargo --version
git --version
```

---

## 6. Obtendo o código-fonte

Meu repositório está hospedado no GitHub:

**https://github.com/Ronilsondev/automacao-ibutumy-desktop**

Para baixar o projeto:

```bash
git clone https://github.com/Ronilsondev/automacao-ibutumy-desktop.git
```

Entro na pasta:

```bash
cd automacao-ibutumy-desktop
```

---

## 7. Preparando as dependências do projeto

### 7.1. Instalar as dependências do frontend

Dentro da pasta do projeto, executo:

```bash
npm ci
```

Esse comando instala as dependências de acordo com o arquivo `package-lock.json`.

### 7.2. Preparar o ambiente Python

Crio um ambiente virtual para manter as dependências Python isoladas:

```bash
python -m venv .venv
```

Ativo o ambiente:

```bash
source .venv/bin/activate
```

Atualizo o instalador:

```bash
python -m pip install --upgrade pip
```

Instalo o Playwright:

```bash
python -m pip install playwright==1.65.2
```

Instalo o navegador Chromium:

```bash
python -m playwright install chromium
```

Caso o Playwright informe que faltam bibliotecas do sistema para executar o Chromium, verifico as dependências indicadas pela própria ferramenta e instalo os pacotes correspondentes no BigLinux.

**Observação:** o worker precisa encontrar o Python e o Playwright no ambiente preparado. Mantenho o ambiente virtual disponível na pasta do projeto para facilitar essa integração.

---

## 8. Executando o aplicativo em desenvolvimento

Com as dependências instaladas, posso iniciar o aplicativo em modo de desenvolvimento:

```bash
npx tauri dev
```

O Tauri compila o backend Rust, inicia o ambiente frontend e abre a janela do aplicativo.

Esse modo é indicado para desenvolvimento, testes e manutenção.

---

## 9. Compilando a versão desktop

Quando quero gerar uma versão compilada do aplicativo, utilizo:

```bash
npx tauri build
```

Os arquivos gerados ficam dentro de:

```text
src-tauri/target/release/bundle/
```

O formato final disponibilizado depende das configurações de empacotamento do projeto.

---

## 10. Como utilizar o aplicativo

Depois de abrir o Automação Ibutumy Desktop, sigo esta sequência.

### Etapa 1 — Configurar as credenciais

Acesso a seção Configurações e cadastro as credenciais que utilizo no Ibutumy.

As credenciais são armazenadas pelo mecanismo seguro de armazenamento do sistema operacional.

Não preciso colocar minha senha em arquivos Python ou no código-fonte.

### Etapa 2 — Preparar as planilhas

Organizo os arquivos Excel com os dados dos estudantes.

Utilizo o padrão de nomenclatura:

```text
nota_100.xlsx
nota_101.xlsx
nota_102.xlsx
nota_103.xlsx
nota_200.xlsx
```

O número identifica a turma.

Cada arquivo deve conter os dados necessários para o lançamento, incluindo:

- Matrícula.
- Nome do estudante.
- Nota.

Exemplo ilustrativo:

| Matrícula | Nome | Nota |
|---|---|---:|
| 000001 | Aluno Exemplo | 8,5 |
| 000002 | Outro Exemplo | 7,0 |
| 000003 | Estudante Teste | 9,0 |

Os dados acima são fictícios.

**Importante:** não utilizo dados reais de estudantes em exemplos públicos ou no repositório.

### Etapa 3 — Importar as planilhas

Acesso a seção Planilhas e seleciono os arquivos Excel que desejo utilizar.

Depois da importação, confiro:

- Se a turma foi identificada corretamente.
- Se os nomes dos estudantes foram interpretados corretamente.
- Se as matrículas estão presentes.
- Se as notas foram lidas corretamente.
- Se existem problemas ou avisos de validação.

Só avanço quando os dados estão conferidos.

### Etapa 4 — Configurar a automação

Acesso a seção Automação.

Configuro as informações da avaliação:

- Componente curricular.
- Período letivo.
- Data da avaliação.
- Tipo de avaliação: AV1 ou AV2.
- Conteúdo avaliado.
- Turmas que serão processadas.

Os períodos disponíveis são:

```text
1º Período
2º Período
3º Período
4º Período
```

### Etapa 5 — Iniciar o processamento

Depois de revisar as configurações, inicio a automação.

O worker Python utiliza Playwright para acessar o Ibutumy e executar o fluxo configurado.

Durante o processamento, acompanho as mensagens apresentadas na interface.

### Etapa 6 — Validação dos estudantes

Antes de preencher as notas, a automação verifica a identificação dos estudantes.

A matrícula e o nome são utilizados para conferir se o registro encontrado no portal corresponde ao registro da planilha.

Se houver divergência, a operação deve ser interrompida para evitar o lançamento de uma nota para o estudante errado.

### Etapa 7 — Preenchimento das notas

Com os estudantes identificados, a automação preenche os respectivos campos de notas.

As notas precisam estar dentro do intervalo permitido de 0 a 10.

### Etapa 8 — Relatório da avaliação

Depois do preenchimento das notas, a automação acessa a aba **Fechar e Gerar Relatório**.

Nessa etapa, preenche o campo **Detalhe do conteúdo avaliado**.

Em seguida, percorre os campos da página até alcançar o controle **Salvar e Fechar**.

A automação verifica o elemento que está em foco antes de confirmar a operação.

O botão intermediário **Salvar** não faz parte do fluxo de finalização utilizado.

### Etapa 9 — Conferir o resultado

Depois da confirmação, a aplicação verifica o resultado apresentado pelo portal.

Não considero uma operação concluída apenas porque o comando de teclado foi enviado. É necessário verificar a confirmação do Ibutumy.

Se o resultado for incerto, não repito automaticamente o lançamento. Primeiro confiro o estado do diário no portal.

---

## 11. Segurança e cuidados durante o uso

Desenvolvi a automação com algumas proteções para reduzir erros durante o lançamento.

Entre elas:

- Conferência de matrícula e nome.
- Validação das notas.
- Verificação dos campos necessários.
- Verificação do controle de finalização.
- Bloqueio do salvamento quando existem pendências.
- Interrupção em caso de falhas.
- Preservação da página aberta quando ocorre uma falha no relatório.
- Proteção contra repetição automática de uma operação com resultado incerto.

Mesmo com essas proteções, sempre confiro o resultado diretamente no Ibutumy.

Também recomendo testar primeiro com uma turma e uma avaliação antes de processar várias turmas.

---

## 12. Executando os testes

Para verificar o worker Python, ativo o ambiente virtual:

```bash
source .venv/bin/activate
```

Executo os testes:

```bash
python -m unittest discover \
  -s automation-worker/tests \
  -p "test_*.py"
```

Para verificar a compilação do frontend:

```bash
npm run build
```

Para verificar o backend Rust:

```bash
cd src-tauri
cargo check
```

Esses comandos ajudam a identificar problemas antes de realizar alterações ou publicar uma nova versão.

---

## 13. Estrutura do projeto

A organização principal do repositório é:

```text
automacao-ibutumy-desktop/
│
├── automation-worker/
│   ├── ibutumy_worker.py
│   └── tests/
│       └── test_worker.py
│
├── src/
│   ├── components/
│   │   ├── AutomationDiagnostics.tsx
│   │   └── Sidebar.tsx
│   │
│   ├── pages/
│   │   ├── Automacao.tsx
│   │   ├── Planilhas.tsx
│   │   └── ...
│   │
│   ├── types/
│   │   ├── automation.ts
│   │   ├── excel.ts
│   │   └── navigation.ts
│   │
│   └── App.tsx
│
├── src-tauri/
│   ├── src/
│   │   ├── automation/
│   │   ├── excel/
│   │   ├── credentials.rs
│   │   └── lib.rs
│   │
│   ├── Cargo.toml
│   ├── Cargo.lock
│   └── tauri.conf.json
│
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

---

## 14. Privacidade e dados sensíveis

Tenho cuidado especial com as informações utilizadas no lançamento de notas.

Não devo versionar no GitHub:

- CPF ou matrícula utilizados para autenticação.
- Senhas.
- Credenciais de acesso.
- Arquivos de configuração com dados secretos.
- Planilhas reais de estudantes.
- Nomes e matrículas de estudantes.
- Notas reais.

As credenciais devem permanecer no armazenamento seguro do sistema.

As planilhas escolares devem ser mantidas localmente e não devem ser publicadas no repositório.

---

## 15. Limitações e manutenção

A automação depende da estrutura e do funcionamento do portal Ibutumy.

Se o portal modificar seus campos, botões, abas ou fluxo de navegação, poderá ser necessário atualizar os seletores e a lógica do Playwright.

Também considero importante manter atualizadas as dependências do projeto e testar as alterações antes de utilizar uma nova versão em lançamentos reais.

---

## 16. Repositório e autoria

Desenvolvi este projeto como uma ferramenta independente para auxiliar minhas atividades de lançamento de notas.

**Autor:** Ronilson Vieira

**GitHub:** [@Ronilsondev](https://github.com/Ronilsondev)

**Repositório:** [automacao-ibutumy-desktop](https://github.com/Ronilsondev/automacao-ibutumy-desktop)

---

## 17. Considerações finais

Este projeto representa a integração de diferentes áreas do meu interesse em tecnologia: desenvolvimento de software, automação, programação, educação e sistemas Linux.

Utilizo o BigLinux como ambiente de desenvolvimento, Rust e Tauri para construir a aplicação desktop, React e TypeScript para desenvolver a interface e Python com Playwright para automatizar o acesso ao Ibutumy.

Minha intenção é continuar aprimorando o aplicativo, tornando o processo de lançamento de notas mais organizado, confiável e eficiente.

**A próxima fronteira é o conhecimento. Nossa missão é explorar.**

---

*Este é um projeto independente. Não é um software oficial do IEMA nem do sistema Ibutumy. Seu uso deve respeitar as normas institucionais e as responsabilidades de conferência dos lançamentos.*
