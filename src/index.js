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

function isChecked(value) {
  return value === true ||
    value === "true" ||
    value === "on" ||
    value === "1" ||
    value === 1;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // ==========================================
    // PRUEBA TEMPORAL DE ENVÍO DIRECTO CON RESEND
    // ==========================================

    if (url.pathname === "/api/resend-check") {

      if (request.method !== "GET") {
        return json({
          error: "Método no permitido"
        }, 405);
      }

      if (!env.RESEND_API_KEY) {
        return json({
          error: "RESEND_API_KEY no configurada"
        }, 500);
      }

      try {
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
              to: ["delivered@resend.dev"],
              subject: "Prueba técnica de Sara Health",
              html: "<h2>Prueba de envío</h2><p>Conexión directa desde Cloudflare Worker.</p>"
            })
          }
        );

        const body = await response.text();

        console.log("RESEND_SEND_TEST:", JSON.stringify({
          status: response.status,
          statusText: response.statusText,
          responseUrl: response.url,
          headers: Object.fromEntries(
            response.headers.entries()
          ),
          bodyLength: body.length,
          body: body
        }));

        return json({
          test: "Resend email sending",
          status: response.status,
          success: response.ok,
          response: body
        }, response.ok ? 200 : 502);

      } catch (error) {
        console.error(
          "RESEND_SEND_TEST_ERROR:",
          error.message
        );

        return json({
          error: "Error de conexión con Resend",
          details: error.message
        }, 500);
      }
    }

    // ==========================================
    // SERVIR NORMALMENTE EL SITIO WEB
    // ==========================================

    if (url.pathname !== "/api/contact") {
      return env.ASSETS.fetch(request);
    }

    // ==========================================
    // FORMULARIO DE CONTACTO
    // ==========================================

    // Solo aceptar POST
    if (request.method !== "POST") {
      return json({
        error: "Método no permitido"
      }, 405);
    }

    // Verificar API Key
    if (!env.RESEND_API_KEY) {
      console.error("Falta RESEND_API_KEY");

      return json({
        error: "Servicio de correo no configurado"
      }, 500);
    }

    try {
      const data = await request.json();

      // Diagnóstico sin registrar datos personales
      console.log("FORM_FIELDS_RECEIVED:", JSON.stringify({
        fields: Object.keys(data),
        nombre: Boolean(data.nombre || data.name),
        telefono: Boolean(data.telefono || data.phone),
        email: Boolean(data.email),
        mensaje: Boolean(data.mensaje || data.message),
        consentimiento: isChecked(
          data.consentimiento ?? data.consent
        ),
        website: Boolean(data.website)
      }));

      // Protección contra bots
      if (data.website) {
        return json({
          success: true
        });
      }

      // Capturar campos del formulario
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

      const consent = isChecked(
        data.consentimiento ?? data.consent
      );

      // Validar campos obligatorios
      const missing = [];

      if (!name) missing.push("nombre");
      if (!phone) missing.push("telefono");
      if (!email) missing.push("email");
      if (!message) missing.push("mensaje");
      if (!consent) missing.push("consentimiento");

      if (missing.length > 0) {
        console.error(
          "FORM_VALIDATION_FAILED:",
          JSON.stringify({ missing })
        );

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

      // Construir correo HTML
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

      // Enviar correo con Resend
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

      // Diagnóstico ampliado de errores
      if (!response.ok) {
        const errorDetails = await response.text();

        console.error("RESEND_DIAGNOSTIC:", JSON.stringify({
          status: response.status,
          statusText: response.statusText,
          responseUrl: response.url,
          redirected: response.redirected,
          headers: Object.fromEntries(
            response.headers.entries()
          ),
          bodyLength: errorDetails.length,
          body: errorDetails
        }));

        return json({
          error: "No fue posible enviar el mensaje. Intenta nuevamente."
        }, 502);
      }

      const resendResult = await response.json();

      console.log("RESEND_SUCCESS:", JSON.stringify({
        id: resendResult.id || null
      }));

      return json({
        success: true,
        message: "Mensaje enviado correctamente."
      });

    } catch (error) {
      console.error(
        "ERROR_PROCESANDO_CONTACTO:",
        error.message
      );

      return json({
        error: "Error procesando la solicitud."
      }, 500);
    }
  }
};
