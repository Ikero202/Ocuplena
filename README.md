Proyectos de Ocuplena para Google Play y App Store.
android/  Dos aplicaciones: com.ocuplena.app y com.ocuplena.negocios. Se compilan con «gradle bundleRelease» (SDK de Android 36).
ios/      Las mismas dos. Se compilan con Xcode 26, tras ejecutar «xcodegen».
.github/  Compila las dos en la nube y guarda las de Android para probarlas en un móvil.
Estado: escritos, sin compilar ni probar en un móvil.
Inicio de sesión: se abre en el navegador seguro del teléfono y vuelve por com.ocuplena.app:/entrar.
Recordatorios: la web entrega la lista de citas con ocuRecuerda() y los programa el teléfono.
