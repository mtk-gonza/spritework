# Créditos y licencias

Spritework Desktop incluye código de terceros. Los archivos originales conservan
sus avisos de copyright en las cabeceras.

## Núcleo Tibia (`src/shared/tibia/core`)

Derivado de **OpenTibia Tools** (https://github.com/ppnowak/opentibia-tools),
publicado bajo licencia **ISC**. Cubre lectura/escritura de `Tibia.dat`,
`Tibia.spr`, CWM, conversión entre versiones y validación.

## Decodificador LZMA (`src/shared/lzma`)

Derivado de **lzma-purejs** (https://github.com/cscott/lzma-purejs), licencia **MIT**:

- Copyright (c) 2011 Gary Linscott
- Copyright (c) 2011-2012 Juan Mellado
- Copyright (c) 2013 C. Scott Ananian

Port del LZMA SDK de Igor Pavlov (dominio público). Se usa para leer y escribir
las hojas de sprites `.bmp.lzma` de los clientes 11+.

## Formato de apariencias

Los números de campo y enums de `appearances.dat` siguen el esquema público
`appearances.proto` usado por Canary/OTClient.

## Archivos de cliente

Spritework Desktop no distribuye archivos de Tibia. El editor solo lee y escribe
los archivos que el usuario abre desde su propia carpeta del cliente.
