function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8"
    }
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

    // Las demás solicitudes se sirven desde el sitio web
    if (url.pathname !== "/api/contact") {
      return env.ASSETS.fetch(request);
    }

    // Solo aceptar solicitudes POST
    if (request.method !== "POST") {
      return json({ error: "Método no permitido" }, 405);
    }

    // Verificar que exista la clave de Resend
    if (!env.RESEND_API_KEY) {
      return json({
        error: "Servicio de correo no configurado"
      }, 500);
    }

    try {
      const data = await request.json();

      // Protección contra bots mediante campo trampa
      if (data.website) {
        return json({ success: true });
      }

      // Capturar los nombres reales enviados por el formulario
      const name = String(
        data.nombre || data.name || ""
      ).trim();

      const phone = String(
        data.telefono || data.phone || ""
      ).trim();

      const email = String(
        data.email || ""
      ).trim();

      const service = String(
        data.servicio || data.service || ""
      ).trim();

      const city = String(
        data.ciudad || data.city || ""
      ).trim();

      const message = String(
        data.mensaje || data.message || ""
      ).trim();

      const consent = Boolean(
        data.consentimiento || data.consent
      );

      // Validación de campos obligatorios
      if (
        !name ||
        !phone ||
        !email ||
        !message ||
        !consent
      ) {
        return json({
          error: "Completa los campos obligatorios."
        }, 400);
      }

      // Validar formato del correo
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({
          error: "El correo electrónico no es válido."
        }, 400);
      }

      // Preparar contenido del correo
      const html = `
        <h2>Nuevo contacto desde Sara Health</h2>

        <p><strong>Nombre:</strong>
        ${escapeHtml(name)}</p>

        <p><strong>Teléfono:</strong>
        ${escapeHtml(phone)}</p>

        <p><strong>Correo electrónico:</strong>
        ${escapeHtml(email)}</p>

        <p><strong>Servicio solicitado:</strong>
        ${escapeHtml(service)}</p>

        <p><strong>Ciudad:</strong>
        ${escapeHtml(city)}</p>

        <p><strong>Mensaje:</strong><br>
        ${escapeHtml(message).replace(/\n/g, "<br>")}</p>

        <hr>
        <p>Mensaje enviado desde el formulario web de Sara Health.</p>
      `;

      // Enviar correo mediante Resend
      const response = await fetch(
        "https://api.resend.com/emails",
        {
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
        }
      );

      if (!response.ok) {
        const errorDetails = await response.text();

        console.error(
          "Error de Resend:",
          response.status,
          errorDetails
        );

        return json({
          error: "No fue posible enviar el mensaje. Intenta nuevamente."
        }, 502);
      }

      return json({
        success: true,
        message: "Mensaje enviado correctamente."
      });

    } catch (error) {
      console.error("Error procesando contacto:", error);

      return json({
        error: "Error procesando la solicitud."
      }, 500);
    }
  }
};
