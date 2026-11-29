import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router';
import { QRCodeSVG } from 'qrcode.react';
import './style.css';

async function api(caminho, dados, signal) {
  const opcoes = dados === undefined
    ? { signal }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados), signal };
  const resposta = await fetch('/api' + caminho, opcoes);
  if (resposta.status === 204) return null;
  const corpo = await resposta.json();
  if (!resposta.ok) {
    throw Object.assign(new Error(corpo.erro?.mensagem || 'Não foi possível concluir a solicitação.'), corpo.erro, {
      status: resposta.status,
    });
  }
  return corpo;
}

function useConsulta(caminho) {
  const [resultado, setResultado] = useState({});
  useEffect(() => {
    if (!caminho) return;
    const controlador = new AbortController();
    api(caminho, undefined, controlador.signal)
      .then((dados) => setResultado({ caminho, dados }))
      .catch((erro) => {
        if (!controlador.signal.aborted) setResultado({ caminho, erro });
      });
    return () => controlador.abort();
  }, [caminho]);
  return resultado.caminho === caminho ? resultado : {};
}

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const dataFiltro = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' });
const mensagem = (erro) => erro.mensagem || 'Não foi possível comunicar com o servidor. Tente novamente.';
const statusTexto = {
  CONFIRMADA: 'Inscrição confirmada',
  PENDENTE_PAGAMENTO: 'Aguardando pagamento',
  CANCELADA: 'Inscrição cancelada',
};

function Problema({ erro, moverFoco = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (moverFoco) ref.current?.focus();
  }, [erro, moverFoco]);
  if (!erro) return null;
  return (
    <div className="aviso erro" role="alert" tabIndex={-1} ref={ref}>
      <strong aria-hidden="true">!</strong>
      <div>
        <div>{mensagem(erro)}</div>
        {Object.values(erro.campos || {}).length > 0 && (
          <ul>{Object.values(erro.campos).map((texto, i) => <li key={i}>{texto}</li>)}</ul>
        )}
        {erro.codigo === 'NAO_AUTENTICADO' && <Link to="/entrar">Voltar ao login</Link>}
      </div>
    </div>
  );
}

function Campo({ id, rotulo, erro, ...props }) {
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <input id={id} name={id} aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? id + '-erro' : undefined} {...props} />
      {erro && <small className="erro-campo" id={id + '-erro'}>{erro}</small>}
    </div>
  );
}

function Entrar({ aoEntrar }) {
  const { dados: config } = useConsulta('/config');
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const navegar = useNavigate();
  async function enviar(evento) {
    evento.preventDefault();
    if (enviando) return;
    setErro(null);
    setEnviando(true);
    try {
      aoEntrar(await api('/auth/login', Object.fromEntries(new FormData(evento.currentTarget))));
      navegar('/eventos', { replace: true });
    } catch (falha) {
      setErro(falha);
    } finally {
      setEnviando(false);
    }
  }
  return (
    <section className="cartao login">
      <h1>Entre no Particypa</h1>
      <p>Acesse sua conta para se inscrever em eventos.</p>
      <Problema erro={erro} moverFoco />
      <form onSubmit={enviar} className="formulario">
        <Campo id="email" rotulo="E-mail" type="email" autoComplete="username" required erro={erro?.campos?.email} />
        <Campo id="senha" rotulo="Senha" type="password" autoComplete="current-password" required erro={erro?.campos?.senha} />
        <button disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
      </form>
      {config?.demo && <p className="nota">Ambiente de demonstração. Use uma das contas fictícias indicadas no guia da entrega.</p>}
    </section>
  );
}

function avisoEvento(evento) {
  if (evento.cancelado) return 'Evento cancelado';
  if (!evento.inscricoes_abertas) return 'Fora do período de inscrições';
  if (!evento.vagas_restantes) return 'Evento lotado';
  return evento.vagas_restantes + (evento.vagas_restantes === 1 ? ' vaga' : ' vagas');
}

const filtroInicial = { busca: '', local: '', tipo: '', regiao: '', tema: '', preco: '', data: '' };
function normalizar(texto) {
  return texto.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{Diacritic}/gu, '');
}
function Eventos() {
  const { dados: todos, erro } = useConsulta('/eventos');
  const [filtros, setFiltros] = useState(filtroInicial);
  const alterar = (evento) => setFiltros({ ...filtros, [evento.target.name]: evento.target.value });
  const visiveis = todos?.filter((evento) => (
    normalizar(evento.titulo).includes(normalizar(filtros.busca.trim()))
      && normalizar(evento.local).includes(normalizar(filtros.local.trim()))
      && ['tipo', 'regiao', 'tema'].every((chave) => !filtros[chave] || filtros[chave] === evento[chave])
      && (!filtros.data || dataFiltro.format(new Date(evento.data_evento)) === filtros.data)
      && (!filtros.preco || (Number(evento.taxa) === 0) === (filtros.preco === 'gratis'))
  ));
  return (
    <>
      <h1>Eventos</h1>
      <Problema erro={erro} />
      {!todos && !erro && <p role="status">Carregando eventos…</p>}
      {todos && (
        <>
          <form className="cartao filtros" aria-label="Busca e filtros de eventos" onSubmit={(e) => e.preventDefault()}>
            <Campo id="busca" rotulo="Buscar por nome" value={filtros.busca} onChange={alterar} type="search" />
            <Campo id="local" rotulo="Local" value={filtros.local} onChange={alterar} type="search" />
            <Campo id="data" rotulo="Data" value={filtros.data} onChange={alterar} type="date" />
            {[['tipo', 'Tipo'], ['regiao', 'Região'], ['tema', 'Tema']].map(([chave, rotulo]) => (
              <label key={chave}>{rotulo}
                <select name={chave} value={filtros[chave]} onChange={alterar}>
                  <option value="">Todos</option>
                  {[...new Set(todos.map((evento) => evento[chave]))].sort().map((valor) => (
                    <option key={valor}>{valor}</option>
                  ))}
                </select>
              </label>
            ))}
            <label>Preço
              <select name="preco" value={filtros.preco} onChange={alterar}>
                <option value="">Todos</option><option value="gratis">Gratuito</option><option value="pago">Pago</option>
              </select>
            </label>
            <button type="button" className="secundario" onClick={() => setFiltros(filtroInicial)}>Limpar filtros</button>
          </form>
          <p role="status" className="nota">{visiveis.length === 1 ? '1 evento' : visiveis.length + ' eventos'}</p>
          {visiveis.length === 0 && <p>Nenhum evento corresponde aos filtros.</p>}
          <div className="grade">
            {visiveis.map((evento) => (
              <article className="cartao evento" key={evento.id}>
                <p className="tipo">{evento.tipo}</p>
                <h2><Link to={'/eventos/' + evento.id + '/inscricao'}>{evento.titulo}</Link></h2>
                <p>{dataHora.format(new Date(evento.data_evento))}</p>
                <p>{evento.local}</p>
                <p className="estado">{Number(evento.taxa) ? moeda.format(evento.taxa) : 'Gratuito'} · {avisoEvento(evento)}</p>
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Inscrever({ pessoa }) {
  const { id } = useParams();
  const { dados: evento, erro: erroEvento } = useConsulta('/eventos/' + id);
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const navegar = useNavigate();

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    setErro(null);
    setEnviando(true);
    try {
      const inscricao = await api('/eventos/' + id + '/inscricoes', Object.fromEntries(new FormData(e.currentTarget)));
      navegar('/inscricoes/' + inscricao.id, { replace: true });
    } catch (falha) {
      setErro(falha);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <Link className="voltar" to="/eventos">← Voltar aos eventos</Link>
      <h1>{evento?.titulo || 'Inscrição em evento'}</h1>
      <Problema erro={erroEvento} />
      {!evento && !erroEvento && <p role="status">Carregando evento…</p>}
      {evento && (
        <div className="detalhes">
          <section className="cartao">
            <h2>Sobre o evento</h2>
            <p>{evento.descricao}</p>
            <dl>
              <dt>Data e horário</dt><dd>{dataHora.format(new Date(evento.data_evento))}</dd>
              <dt>Local</dt><dd>{evento.local}</dd>
              <dt>Tipo</dt><dd>{evento.tipo}</dd>
              <dt>Taxa</dt><dd>{Number(evento.taxa) ? moeda.format(evento.taxa) : 'Gratuito'}</dd>
              <dt>Disponibilidade</dt><dd>{avisoEvento(evento)}</dd>
            </dl>
          </section>
          <section className="cartao">
            <h2>Dados da inscrição</h2>
            {evento.inscricoes_abertas && evento.vagas_restantes > 0 ? (
              <>
                <Problema erro={erro} moverFoco />
                <form className="formulario" onSubmit={enviar} key={id}>
                  <Campo id="nome" rotulo="Nome completo (obrigatório)" defaultValue={pessoa.nome}
                    maxLength={120} autoComplete="name" required erro={erro?.campos?.nome} />
                  <Campo id="email" rotulo="E-mail (obrigatório)" type="email" defaultValue={pessoa.email}
                    maxLength={254} autoComplete="email" required erro={erro?.campos?.email} />
                  <Campo id="telefone" rotulo="Telefone (opcional)" type="tel" defaultValue={pessoa.telefone || ''}
                    maxLength={25} autoComplete="tel" erro={erro?.campos?.telefone} />
                  <button disabled={enviando}>{enviando ? 'Enviando…' : 'Confirmar inscrição'}</button>
                </form>
              </>
            ) : <p className="aviso">{avisoEvento(evento)}. Este evento não está aceitando inscrições.</p>}
          </section>
        </div>
      )}
    </>
  );
}

function MinhasInscricoes() {
  const { dados: lista, erro } = useConsulta('/inscricoes/me');
  return (
    <>
      <h1>Minhas inscrições</h1>
      <Problema erro={erro} />
      {!lista && !erro && <p role="status">Carregando inscrições…</p>}
      {lista?.length === 0 && <p>Você ainda não realizou inscrições. <Link to="/eventos">Ver eventos</Link></p>}
      {lista?.length > 0 && (
        <ul className="lista">
          {lista.map((inscricao) => (
            <li className="cartao" key={inscricao.id}>
              <h2><Link to={'/inscricoes/' + inscricao.id}>{inscricao.evento}</Link></h2>
              <p>{statusTexto[inscricao.status]}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function MinhaInscricao() {
  const { id } = useParams();
  const { dados, erro } = useConsulta('/inscricoes/' + id);
  const { dados: qr, erro: erroQr } = useConsulta(dados?.qrcode_disponivel ? '/inscricoes/' + id + '/qrcode' : null);
  return (
    <>
      <Link className="voltar" to="/inscricoes">← Minhas inscrições</Link>
      <h1>Minha inscrição</h1>
      <Problema erro={erro} />
      {!dados && !erro && <p role="status">Carregando inscrição…</p>}
      {dados && (
        <section className="cartao comprovante">
          <h2>{dados.evento}</h2>
          <p className="aviso">{statusTexto[dados.status]}</p>
          {dados.status === 'PENDENTE_PAGAMENTO' && <p>Taxa de {moeda.format(dados.valor_taxa)}. O pagamento segue no UC-004. O QR Code será disponibilizado após a confirmação do pagamento.</p>}
          <Problema erro={erroQr} />
          {dados.qrcode_disponivel && !qr && !erroQr && <p role="status">Carregando QR Code…</p>}
          {qr && (
            <figure>
              <QRCodeSVG value={qr.codigo_qr} title="QR Code de identificação da inscrição" role="img" size={176} marginSize={4} />
              <figcaption>Código de identificação<br /><code>{qr.codigo_qr}</code></figcaption>
            </figure>
          )}
        </section>
      )}
    </>
  );
}

function Aplicacao() {
  const [pessoa, setPessoa] = useState(undefined);
  const [erro, setErro] = useState(null);
  const [saindo, setSaindo] = useState(false);
  const { pathname } = useLocation();
  const conteudo = useRef(null);
  useEffect(() => {
    const controlador = new AbortController();
    api('/auth/me', undefined, controlador.signal)
      .then(setPessoa)
      .catch((falha) => {
        if (controlador.signal.aborted) return;
        if (falha.status !== 401) setErro(falha);
        setPessoa(null);
      });
    return () => controlador.abort();
  }, []);
  useEffect(() => {
    conteudo.current?.focus();
  }, [pathname]);

  async function sair() {
    setSaindo(true);
    setErro(null);
    try {
      await api('/auth/logout', {});
      setPessoa(null);
    } catch (falha) {
      setErro(falha);
    } finally {
      setSaindo(false);
    }
  }

  return (
    <>
      <a className="pular" href="#conteudo">Pular para o conteúdo</a>
      <header>
        <div className="cabecalho">
          <Link className="marca" to={pessoa ? '/eventos' : '/entrar'}>Particypa</Link>
          {pessoa && (
            <nav aria-label="Navegação principal">
              <NavLink to="/eventos">Eventos</NavLink>
              <NavLink to="/inscricoes">Minhas inscrições</NavLink>
              <button className="sair" onClick={sair} disabled={saindo}>Sair</button>
            </nav>
          )}
        </div>
      </header>
      <main id="conteudo" ref={conteudo} tabIndex={-1}>
        <Problema erro={erro} />
        {pessoa === undefined ? <p role="status">Carregando sessão…</p> : (
          <Routes>
            <Route path="/entrar" element={pessoa ? <Navigate to="/eventos" replace /> : <Entrar aoEntrar={setPessoa} />} />
            <Route path="/eventos" element={pessoa ? <Eventos /> : <Navigate to="/entrar" replace />} />
            <Route path="/eventos/:id/inscricao" element={pessoa ? <Inscrever pessoa={pessoa} /> : <Navigate to="/entrar" replace />} />
            <Route path="/inscricoes" element={pessoa ? <MinhasInscricoes /> : <Navigate to="/entrar" replace />} />
            <Route path="/inscricoes/:id" element={pessoa ? <MinhaInscricao /> : <Navigate to="/entrar" replace />} />
            <Route path="*" element={<Navigate to={pessoa ? '/eventos' : '/entrar'} replace />} />
          </Routes>
        )}
      </main>
    </>
  );
}

createRoot(document.getElementById('root')).render(<BrowserRouter><Aplicacao /></BrowserRouter>);
