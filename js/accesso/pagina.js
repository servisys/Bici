// /accesso/: parte verso Entra (codice di scambio con PKCE, fatto da MSAL) e raccoglie il ritorno.
// Il gettone va al server di Xplore, che lo controlla e apre la sessione; qui non si conserva.
import { ritornoInterno } from './torna.js';

const $ = id => document.getElementById(id);
const TORNA = 'accesso-torna';
const dallaHome = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function guasto(testo) {
  $('stato').hidden = true;
  $('errore').textContent = `${testo}\n\n(Aperto dall'icona sulla Home: ${dallaHome ? 'sì' : 'no'})`;
  $('errore').hidden = false;
  $('riprova').hidden = false;
}

const MESSAGGI = {
  email_gia_usata: 'Esiste già un account con questa email. Entra con il modo che hai usato la prima volta.',
  nonce: 'L’accesso è scaduto o è cominciato in un’altra finestra. Riprova.',
  bloccato: 'Questo account è bloccato.',
  troppe_richieste: 'Troppi tentativi. Aspetta un minuto e riprova.',
};

async function chiedi(url, opzioni) {
  const r = await fetch(url, { cache: 'no-store', ...opzioni });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(MESSAGGI[corpo.errore] || `Il server ha rifiutato l'accesso (${r.status} ${corpo.errore || ''}).`);
  return corpo;
}

async function avvia() {
  const query = new URLSearchParams(location.search);
  const ritorno = /[#&](code|error)=/.test(location.hash);
  const fai = query.get('fai');
  if (!ritorno && fai !== 'entra' && fai !== 'crea') return location.replace('/account/');

  const config = await chiedi('/auth/config');
  if (!config.clientId) throw new Error('Accesso non ancora configurato: manca l’ID dell’applicazione.');
  const app = new msal.PublicClientApplication({
    auth: {
      clientId: config.clientId, authority: config.authority,
      knownAuthorities: config.host, redirectUri: `${location.origin}/accesso/`,
    },
    // il giro a redirezione vuole sessionStorage; dopo il controllo del server si svuota (clearCache)
    cache: { cacheLocation: 'sessionStorage' },
  });
  await app.initialize();
  const esito = await app.handleRedirectPromise({ navigateToLoginRequestUrl: false });

  if (esito) {
    await chiedi('/auth/entra', { method: 'POST', body: JSON.stringify({ id_token: esito.idToken }) });
    await app.clearCache();
    const torna = ritornoInterno(sessionStorage.getItem(TORNA), location.origin);
    sessionStorage.removeItem(TORNA);
    return location.replace(torna);
  }
  if (ritorno) throw new Error('Il ritorno non corrisponde a un accesso cominciato qui. Riprova.');

  sessionStorage.setItem(TORNA, ritornoInterno(query.get('torna'), location.origin));
  const { nonce } = await chiedi('/auth/nonce');
  // l'indirizzo senza ?fai= evita che il tasto Indietro riparta da solo verso Entra
  history.replaceState(null, '', '/account/');
  await app.loginRedirect({
    scopes: ['openid', 'profile', 'email'], nonce, prompt: fai === 'crea' ? 'create' : 'select_account',
    redirectStartPage: `${location.origin}/accesso/`,
  });
}

avvia().catch(e => guasto(e.errorMessage ? `Accesso non riuscito.\n${e.errorMessage}` : e.message));
