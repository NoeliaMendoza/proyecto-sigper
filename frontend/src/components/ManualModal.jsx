import React from 'react'
import { X, BookOpen, CheckCircle2 } from 'lucide-react'

export default function ManualModal({ restaurantName, userRole, onClose }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full max-h-[85vh] flex flex-col shadow-lg overflow-hidden">
        <div className="bg-sky-600 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5" />
            <div>
              <h2 className="font-bold text-sm sm:text-base">
                Manual Operativo de Usuario · SIGPER
              </h2>
              <p className="text-xs text-sky-100">
                {restaurantName} · Perfil activo:{' '}
                {userRole === 'admin' ? 'Administrador' : 'Cocina y Atención'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-sky-100 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-700 leading-relaxed">
          <div className="bg-sky-50 border border-sky-200 rounded-lg p-3.5">
            <div className="font-bold text-sky-900 mb-1">
              Objetivo operativo en recepción de pedidos
            </div>
            <p className="text-sky-800">
              Todo pedido ingresado por código QR en mesa o de manera remota para retiro ingresa en estado{' '}
              <strong>Recibido</strong>. Verifique los platos, ajuste el tiempo estimado si es necesario y pulse{' '}
              <strong>Confirmar e iniciar preparación</strong> en menos de 1,5 minutos.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-slate-900 text-sm">
              1. Flujo de atención de pedidos (Todos los roles)
            </h3>
            <ul className="space-y-1.5">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Recibido → En preparación:</strong> Confirma al comensal que la orden entró a cocina y muestra en su pantalla el tiempo estimado en minutos.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span>
                  <strong>En preparación → Listo para retirar:</strong> Indica al cliente que puede acercarse a retirar su orden o recibirla en su mesa. El cobro se realiza de manera presencial.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Filtro por fecha:</strong> Seleccione cualquier fecha en la barra superior de Pedidos para consultar el total exacto de órdenes atendidas en esa jornada.
                </span>
              </li>
            </ul>
          </div>

          {userRole === 'admin' && (
            <>
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <h3 className="font-bold text-slate-900 text-sm">
                  2. Administración de menú digital (Solo Administrador)
                </h3>
                <p>
                  En la pestaña <strong>Menú y Productos</strong> puede publicar nuevos platos, editar precios, fotografías o tiempos de preparación, y cambiar el estado entre{' '}
                  <strong>Disponible</strong> y <strong>Agotado</strong>. Las fotografías cargadas se optimizan automáticamente a un máximo de 300 KB para apertura rápida en redes móviles. Los platos agotados permanecen visibles en la carta sin botón de compra.
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <h3 className="font-bold text-slate-900 text-sm">
                  3. Códigos QR y campañas promocionales (Solo Administrador)
                </h3>
                <p>
                  En <strong>QR y Promociones</strong> dispone del código QR principal de su restaurante para colocar en mesas y mostrador, además del generador de campañas con código QR propio. Cada campaña contabiliza por separado cuántos pedidos generó sin solicitar datos personales adicionales al cliente. Al pulsar <strong>Retirar</strong>, la oferta desaparece de inmediato de la carta digital.
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <h3 className="font-bold text-slate-900 text-sm">
                  4. Respaldos y aislamiento de datos (Solo Administrador)
                </h3>
                <p>
                  Cada establecimiento opera en un entorno aislado. En <strong>Respaldos y Accesos</strong> puede gestionar las cuentas de su personal, exportar copias de seguridad completas en formato JSON y restaurarlas ante cualquier contingencia.
                </p>
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  )
}
