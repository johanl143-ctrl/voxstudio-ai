# VOXSTUDIO AI

Estudio de voz en el navegador. Hecho con React, Tailwind CSS y Supabase.

## Estado
- Etapa 1 (diseño): lista.
- Etapa 2 (usuarios, proyectos, almacenamiento): lista.
- Etapa 3 (grabador y reproductor): lista.
- Etapa 4 (generar voz con Cartesia): código listo; necesita la clave.
- Etapa 5 (biblioteca y clonación): código listo; necesita la clave.
- Etapa 6 (editor multipista y modificador de voz): lista.
- Etapa 7: pendiente.

El audio se procesa en el navegador (Web Audio y RNNoise), sin servidor FFmpeg.

## Motor de voz
En Supabase > Edge Functions > Secrets, crear `CARTESIA_API_KEY`.
Opcional: `TTS_MONTHLY_LIMIT` (caracteres por usuario al mes, 20000 por defecto) y `VOICE_LIMIT` (modelos por usuario, 5 por defecto).
La función está en `supabase/functions/voz`.

## Ponerlo en marcha
1. Instalar: `npm install`
2. Copiar `.env.example` a `.env` y poner la URL y la clave pública de Supabase.
3. Probar: `npm run dev`
4. Publicar: `npm run build` y subir la carpeta `dist` al alojamiento.

## Supabase
- La base de datos está en `supabase/schema.sql`.
- En Authentication > URL Configuration, poner la dirección donde se publique la página.
- Primer administrador: en el editor SQL,
  `update public.profiles set role = 'admin' where email = 'TU_CORREO';`

## Seguridad
- Cada usuario solo ve sus proyectos y audios (reglas por fila).
- Los audios están en un espacio privado, máximo 50 MB por archivo.
- Las claves de los motores de IA irán en el servidor, nunca en la página.

## Publicar con GitHub Pages
1. El repositorio debe ser público (o tener un plan de pago de GitHub).
2. En Settings > Pages > Source, elegir **GitHub Actions**.
3. En Actions, abrir "Publicar página" y pulsar **Run workflow**.

`.env.production` solo tiene la dirección y la clave pública de Supabase. Nunca pongas ahí claves privadas.
