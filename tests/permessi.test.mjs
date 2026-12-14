import assert from "node:assert/strict";
import test from "node:test";
import { puoAmministrare, puoConsultare, puoModificare } from "../lib/permessi.ts";

test("permessi: amministratore modifica, visualizzatore consulta soltanto", () => {
  assert.equal(puoConsultare({ ruolo: "amministratore" }), true);
  assert.equal(puoModificare({ ruolo: "amministratore" }), true);
  assert.equal(puoAmministrare({ ruolo: "amministratore" }), true);
  assert.equal(puoConsultare({ ruolo: "collaboratore" }), true);
  assert.equal(puoModificare({ ruolo: "collaboratore" }), true);
  assert.equal(puoAmministrare({ ruolo: "collaboratore" }), false);
  assert.equal(puoConsultare({ ruolo: "visualizzatore" }), true);
  assert.equal(puoModificare({ ruolo: "visualizzatore" }), false);
  for (const profilo of [null, undefined, { ruolo: "tutor" }, { ruolo: "sconosciuto" }]) {
    assert.equal(puoConsultare(profilo), false);
    assert.equal(puoModificare(profilo), false);
    assert.equal(puoAmministrare(profilo), false);
  }
});
