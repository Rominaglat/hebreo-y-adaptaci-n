import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import logo from '@/assets/logo.svg';

// Public, unauthenticated page. Genuine terms notice for students and a trust
// signal for reputation/anti-phishing scanners.
export default function Terms() {
  return (
    <main dir="ltr" lang="es" className="min-h-screen bg-background text-foreground">
      <div className="max-w-2xl mx-auto px-5 py-10">
        <header className="flex items-center gap-3 mb-8">
          <img src={logo} alt="Hebreo y Adaptación" className="w-11 h-11 rounded-xl" />
          <div>
            <p className="font-bold leading-tight">Hebreo y Adaptación</p>
            <p className="text-xs text-muted-foreground">Romina Glatstein</p>
          </div>
        </header>

        <h1 className="text-2xl font-bold mb-1">Términos de Uso</h1>
        <p className="text-sm text-muted-foreground mb-8">Última actualización: 9 de diciembre de 2026</p>

        <div className="space-y-6 text-sm leading-relaxed">
          <section>
            <p>
              Al acceder a «Hebreo y Adaptación» (operada por Romina Glatstein) aceptas estos términos.
              Si no estás de acuerdo, no utilices la plataforma.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-primary mb-2">Acceso</h2>
            <p>
              El acceso es personal e intransferible. Eres responsable de mantener la confidencialidad
              de tus credenciales y de toda la actividad realizada desde tu cuenta. No compartas tu
              acceso con terceros.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-primary mb-2">Suscripción y pagos</h2>
            <ul className="list-disc ps-5 space-y-1">
              <li>El acceso se ofrece mediante una suscripción mensual. El precio vigente se muestra en la página de pago antes de confirmar.</li>
              <li>El primer cobro se realiza al suscribirte y luego se renueva automáticamente cada mes, en el mismo día del mes, hasta que la canceles.</li>
              <li>Los pagos se procesan de forma segura a través de Cardcom, procesador de pagos autorizado en Israel. Nosotros no vemos ni guardamos los datos completos de tu tarjeta.</li>
              <li>Después de cada cobro recibirás por correo electrónico el comprobante fiscal correspondiente.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-primary mb-2">Cancelación</h2>
            <p>
              Puedes cancelar tu suscripción en cualquier momento escribiéndonos por correo electrónico o
              por WhatsApp. La cancelación entra en vigor dentro de los 3 días hábiles siguientes a tu
              aviso y a partir de ese momento no se realizarán nuevos cobros. Conservarás el acceso hasta
              el final del período que ya pagaste.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-primary mb-2">Derecho de desistimiento</h2>
            <p>
              De acuerdo con la Ley de Protección al Consumidor de Israel, puedes cancelar la
              contratación dentro de los 14 días posteriores al primer pago. En ese caso te
              reembolsaremos el importe pagado, descontando la parte proporcional del servicio ya
              utilizado y una comisión de cancelación de hasta el 5% del precio o 100 ₪, lo que sea menor.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-primary mb-2">Cambios de precio</h2>
            <p>
              Si el precio de la suscripción cambia, te avisaremos con anticipación. El nuevo precio solo
              se aplicará a tu suscripción con tu consentimiento; si no estás de acuerdo, puedes cancelar
              sin costo.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-primary mb-2">Contenido</h2>
            <p>
              Todos los materiales del curso (vídeos, textos, recursos y ejercicios) son propiedad de
              Romina Glatstein — Hebreo y Adaptación y se ofrecen para tu uso educativo personal. No
              está permitido copiarlos, redistribuirlos ni publicarlos sin autorización.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-primary mb-2">Uso aceptable</h2>
            <p>
              Te comprometes a usar la plataforma de forma lícita y respetuosa, sin intentar acceder a
              cuentas ajenas, interferir con el servicio ni cargar contenido ofensivo o ilegal.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-primary mb-2">Disponibilidad</h2>
            <p>
              Procuramos que el servicio esté disponible de forma continua, pero puede haber
              interrupciones por mantenimiento o causas ajenas. El servicio se ofrece «tal cual», sin
              garantías de disponibilidad ininterrumpida.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-primary mb-2">Cambios</h2>
            <p>
              Podemos actualizar estos términos cuando sea necesario. Publicaremos la versión vigente en
              esta página con su fecha de actualización.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-primary mb-2">Contacto</h2>
            <p>
              Para cualquier duda escríbenos a{' '}
              <a href="mailto:almaanabella83@gmail.com" className="text-primary underline underline-offset-4">
                almaanabella83@gmail.com
              </a>
              .
            </p>
          </section>
        </div>

        <div className="mt-10 pt-6 border-t border-border">
          <Link to="/login" className="inline-flex items-center gap-2 text-sm text-primary hover:underline underline-offset-4">
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> Volver al inicio de sesión
          </Link>
        </div>
      </div>
    </main>
  );
}
