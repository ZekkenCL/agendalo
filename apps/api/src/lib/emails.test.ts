import { describe, expect, it } from "vitest";
import { escapeHtml, formatWhen, renderBookingEmail } from "./emails.js";

const data = {
  clientName: "Camila <script>",
  businessName: "Barbería Don Juan",
  serviceName: "Corte de pelo",
  address: "Av. Irarrázaval 1234",
  startsAt: new Date("2030-03-04T13:00:00Z"),
  bookingsUrl: "http://localhost:3000/mis-reservas",
};

describe("emails", () => {
  it("escapa HTML en los datos del usuario", () => {
    expect(escapeHtml(`<b>"x"</b>`)).toBe("&lt;b&gt;&quot;x&quot;&lt;/b&gt;");
    const { html } = renderBookingEmail("confirmed", data, "America/Santiago");
    expect(html).not.toContain("<script>");
    expect(html).toContain("Camila &lt;script&gt;");
  });

  it("formatea la fecha en hora de Chile y en español", () => {
    expect(formatWhen(data.startsAt, "America/Santiago")).toBe("lunes 4 de marzo a las 10:00");
  });

  it("usa un asunto distinto según el tipo de correo", () => {
    expect(renderBookingEmail("reminder", data, "America/Santiago").subject).toContain("Recordatorio");
    expect(renderBookingEmail("owner-new", data, "America/Santiago").subject).toBe("Nueva reserva: Corte de pelo");
  });

  it("solo muestra el nombre del cliente en los correos al dueño", () => {
    expect(renderBookingEmail("owner-new", data, "America/Santiago").html).toContain("Cliente");
    expect(renderBookingEmail("confirmed", data, "America/Santiago").html).not.toContain(">Cliente<");
  });
});
