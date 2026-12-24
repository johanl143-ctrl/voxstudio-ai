/* audio que pasa de una sección a otra */
let pending = null
export const sendTo = (section, audio) => { pending = { section, audio }; location.hash = section }
export const peek = section => pending?.section === section ? pending.audio : null
export const clear = () => { pending = null }
