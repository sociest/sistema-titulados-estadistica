/**
 * Inserta datos estructurados JSON-LD en el HTML.
 *
 * El contenido se genera con `JSON.stringify` y se aplica un sanitize básico:
 * se escapa `<` para que ningún título publique pueda cerrar la etiqueta
 * `<script>` e inyectar código. No se interpola HTML arbitrario.
 */
export default function JsonLd({ data }: { data: unknown }) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
