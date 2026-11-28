
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname !== "/api/contact") {
      return env.ASSETS.fetch(request);
    }

    if (request.method !== "POST") {
      return json({ error: "Método no permitido" }, 405);
    }

    if (!env.RESEND_API_KEY) {
      return json({ error: "Servicio de correo no configurado" }, 500);
    }

    try {
      const data = await request.json();

      // Campo trampa para bloquear envíos automáticos
      if (data.website) {
        return json({ success: true });
      }

      const name = String(data.name || "").trim();
      const phone = String(data.phone || data.telefono || "").trim();
      const email = String(data.email || "").trim();
      const service = String(data.service || data.servicio || "").trim();
      const city = String(data.city || data.ciudad || "").trim();
      const message = String(data.message || data.mensaje || "").trim();

      if (!name || !phone || !email || !message || !data.consent) {
        return json({ error: "Completa los campos obligatorios." }, 400);
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ error: "El correo electrónico no es válido." }, 400);
      }

      const html = `
        <h2>Nuevo contacto desde Sara Health</h2>
        <p><strong>Nombre:</strong> ${escapeHtml(name)}</p>
        <p><strong>Teléfono:</strong> ${escapeHtml(phone)}</p>
        <p><strong>Correo:</strong> ${escapeHtml(email)}</p>
        <p><strong>Servicio:</strong> ${escapeHtml(service)}</p>
        <p><strong>Ciudad:</strong> ${escapeHtml(city)}</p>
        <p><strong>Mensaje:</strong><br>${escapeHtml(message).replace(/\n/g, "<br>")}</p>
      `;

      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: "Sara Health <notificaciones@envios.sarahealth.com.co>",
          to: ["clientes@sarahealth.com.co"],
          reply_to: email,
          subject: `Nuevo contacto web: ${name}`,
          html
        })
      });

      if (!response.ok) {
        return json({ error: "No fue posible enviar el mensaje." }, 502);
      }

      return json({ success: true });

    } catch (error) {
      return json({ error: "Error procesando la solicitud." }, 500);
    }
  }
};
