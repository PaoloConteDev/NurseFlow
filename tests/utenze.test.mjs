import assert from "node:assert/strict";
import test from "node:test";
import { gestisciRichiestaUtenze } from "../lib/server/utenze.ts";

const idAdmin = "00000000-0000-4000-8000-000000000001";
const idUtente = "00000000-0000-4000-8000-000000000002";
function ambiente({ ruolo = "amministratore", login = true, erroreProfilo = false, erroreRollback = false, erroreCreazione = null, configurato = true, erroreLog = null, erroreEsito = false } = {}) {
  const operazioni = [];
  const registrazioni = [];
  const utente = {
    auth: { getUser: async () => ({ data: { user: login ? { id: idAdmin } : null }, error: null }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ruolo }, error: null }) }) }) }),
    rpc: async (nome, dati) => {
      registrazioni.push([nome, dati]);
      return nome === "avvia_operazione_utenza" ? { data: "richiesta", error: erroreLog } : { data: null, error: erroreEsito ? { message: "err" } : null };
    },
  };
  const admin = {
    auth: { admin: {
      listUsers: async (p) => { operazioni.push(["list", p]); return { data: { users: [{ id: "u", email: "utente@test.it", created_at: "2026-10-09", password: "mai-esporre", user_metadata: { privato: true } }, { id: "senza", email: "senza@test.it" }], total: 52, nextPage: 2 }, error: null }; },
      createUser: async (dati) => { operazioni.push(["create", dati]); return { data: { user: { id: "u", email: dati.email } }, error: erroreCreazione }; },
      deleteUser: async (id) => { operazioni.push(["delete", id]); return { error: erroreRollback ? { message: "err" } : null }; },
    } },
    from: () => ({ select: () => ({ in: async () => ({ data: [{ id: "u", ruolo: "visualizzatore" }], error: null }) }), insert: async (p) => { operazioni.push(["profile", p]); return { error: erroreProfilo ? { message: "err" } : null }; } }),
  };
  return { operazioni, registrazioni, clientAdmin: admin, chiama: (request) => gestisciRichiestaUtenze(request, () => utente, () => { operazioni.push(["admin"]); return configurato ? admin : null; }) };
}
const request = (body, token = "valido", method = body ? "POST" : "GET", query = "") => new Request(`https://nurseflow.test/api/utenze${query}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
const valido = { email: " nuovo@test.it ", password: "password-test", ruolo: "visualizzatore" };

test("utenze: anonimi, sessioni scadute, visualizzatori e tutor non accedono al client amministrativo", async () => {
  for (const [opzioni, token, status] of [[{}, null, 401], [{ login: false }, "x", 401], [{ ruolo: "collaboratore" }, "x", 403], [{ ruolo: "visualizzatore" }, "x", 403], [{ ruolo: "tutor" }, "x", 403], [{ ruolo: null }, "x", 403]]) {
    const a = ambiente(opzioni);
    for (const body of [null, valido]) assert.equal((await a.chiama(request(body, token))).status, status);
    assert.equal((await a.chiama(request({ id: idUtente }, token, "DELETE"))).status, status);
    assert.deepEqual(a.operazioni, []);
    assert.deepEqual(a.registrazioni, []);
  }
});

test("utenze: elenco paginato include gli account senza profilo e non espone dati Auth privati", async () => {
  const a = ambiente();
  const r = await a.chiama(request(null, "valido", "GET", "?pagina=2"));
  const dati = await r.json();
  assert.equal(r.status, 200); assert.equal(r.headers.get("Cache-Control"), "no-store");
  assert.equal(dati.totale, 52); assert.equal(dati.utenti[0].ruolo, "visualizzatore");
  assert.equal(dati.utenti[1].ruolo, null);
  assert.equal("password" in dati.utenti[0], false); assert.equal("user_metadata" in dati.utenti[0], false);
  assert.deepEqual(a.operazioni[1], ["list", { page: 2, perPage: 50 }]);
});

test("utenze: dati invalidi e ruoli arbitrari sono rifiutati prima di creare account", async () => {
  for (const body of [{ ...valido, password: "breve" }, { ...valido, ruolo: "tutor" }, { ...valido, ruolo: "superadmin" }, { ...valido, email: "errata" }]) {
    const a = ambiente(); assert.equal((await a.chiama(request(body))).status, 400); assert.deepEqual(a.operazioni, []);
  }
  const a = ambiente(); assert.equal((await a.chiama(request(null, "valido", "GET", "?pagina=0"))).status, 400);
});

test("utenze: creazione Auth e profilo con entrambi i permessi abilitati", async () => {
  for (const ruolo of ["visualizzatore", "collaboratore", "amministratore"]) {
    const a = ambiente(); const r = await a.chiama(request({ ...valido, ruolo }));
    assert.equal(r.status, 201);
    assert.equal(a.operazioni[1][1].email, "nuovo@test.it"); assert.equal(a.operazioni[1][1].email_confirm, true);
    assert.deepEqual(a.operazioni[2], ["profile", { id: "u", ruolo }]);
    assert.equal("password" in await r.json(), false);
    assert.equal(JSON.stringify(a.registrazioni).includes(valido.password), false);
    assert.equal(a.registrazioni[1][1].p_esito, "successo");
  }
});

test("utenze: cancellazione esplicita, identità valida e divieto di cancellare se stessi", async () => {
  for (const id of ["errato", idAdmin]) {
    const a = ambiente(); const r = await a.chiama(request({ id }, "valido", "DELETE"));
    assert.equal(r.status, id === idAdmin ? 409 : 400);
    assert.deepEqual(a.operazioni, []); assert.deepEqual(a.registrazioni, []);
  }
  const a = ambiente(); const r = await a.chiama(request({ id: idUtente }, "valido", "DELETE"));
  assert.equal(r.status, 200);
  assert.deepEqual(a.operazioni, [["admin"], ["delete", idUtente]]);
  assert.equal(a.registrazioni[0][1].p_azione, "eliminazione");
  assert.equal(a.registrazioni[1][1].p_esito, "successo");
});

test("utenze: audit indisponibile o ultimo admin bloccano la mutazione prima di Auth", async () => {
  for (const error of [{ code: "PGRST202", message: "rpc assente" }, { code: "P0001", message: "Ultimo amministratore" }]) {
    for (const method of ["POST", "DELETE"]) {
      const a = ambiente({ erroreLog: error });
      const r = await a.chiama(request(method === "POST" ? valido : { id: idUtente }, "valido", method));
      assert.equal(r.status, error.code === "PGRST202" ? 503 : 409);
      assert.deepEqual(a.operazioni, [["admin"]]);
    }
  }
});

test("utenze: errore di cancellazione tracciato; errore di audit finale non nasconde un risultato riuscito", async () => {
  const a = ambiente({ erroreRollback: true });
  assert.equal((await a.chiama(request({ id: idUtente }, "valido", "DELETE"))).status, 502);
  assert.equal(a.registrazioni[1][1].p_esito, "errore");
  for (const method of ["POST", "DELETE"]) {
    const b = ambiente({ erroreEsito: true });
    const r = await b.chiama(request(method === "POST" ? valido : { id: idUtente }, "valido", method));
    assert.equal(r.status, method === "POST" ? 201 : 200);
    assert.match((await r.json()).avviso, /Log/);
  }
});

test("utenze: rollback se il profilo fallisce e segnalazione se anche il rollback fallisce", async () => {
  for (const erroreRollback of [false, true]) {
    const a = ambiente({ erroreProfilo: true, erroreRollback }); const r = await a.chiama(request(valido));
    assert.equal(r.status, 502); assert.deepEqual(a.operazioni[3], ["delete", "u"]);
    const { errore } = await r.json(); assert.match(errore, erroreRollback ? /annullamento non riuscito/ : /creazione annullata/);
  }
});

test("utenze: email duplicata non modifica account o permessi esistenti", async () => {
  const a = ambiente({ erroreCreazione: { code: "email_exists" } });
  assert.equal((await a.chiama(request(valido))).status, 409);
  assert.equal(a.operazioni.length, 2);
});

test("utenze: la paginazione oltre 450 utenti non riparte dalla prima pagina", async () => {
  const a = ambiente();
  a.clientAdmin.auth.admin.listUsers = async () => ({ data: { users: Array.from({ length: 50 }, (_, i) => ({ id: `u${i}`, email: `u${i}@test.it` })), total: 600, nextPage: 1 }, error: null });
  const r = await a.chiama(request(null, "valido", "GET", "?pagina=10"));
  const dati = await r.json(); assert.equal(dati.prossimaPagina, 11); assert.equal(dati.totale, 600);
  const ultima = await a.chiama(request(null, "valido", "GET", "?pagina=12"));
  assert.equal((await ultima.json()).prossimaPagina, null);
});

test("utenze: chiave server assente segnala configurazione solo dopo la verifica del ruolo", async () => {
  for (const body of [null, valido]) {
    const a = ambiente({ configurato: false });
    const r = await a.chiama(request(body)); assert.equal(r.status, 503);
    assert.match((await r.json()).errore, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.deepEqual(a.operazioni, [["admin"]]);
    const viewer = ambiente({ ruolo: "visualizzatore", configurato: false });
    assert.equal((await viewer.chiama(request(body))).status, 403);
    assert.deepEqual(viewer.operazioni, []);
  }
});
