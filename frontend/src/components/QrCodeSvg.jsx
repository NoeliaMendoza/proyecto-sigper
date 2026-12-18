import React, { useRef } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Download } from 'lucide-react'

export default function QrCodeSvg({
  value = 'http://localhost:5173',
  size = 104,
  downloadName = '',
  title = '',
}) {
  const wrapperRef = useRef(null)

  const handleDownloadPng = () => {
    const svgEl = wrapperRef.current?.querySelector('svg')
    if (!svgEl) return

    const serializer = new XMLSerializer()
    const svgStr = serializer.serializeToString(svgEl)
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)

    const img = new Image()
    img.onload = () => {
      const padding = 28
      const headerHeight = title ? 34 : 0
      const canvasSize = Math.max(320, size * 3)
      const canvas = document.createElement('canvas')
      canvas.width = canvasSize + padding * 2
      canvas.height = canvasSize + padding * 2 + headerHeight

      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      if (title) {
        ctx.fillStyle = '#0284c7'
        ctx.font = 'bold 16px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(title, canvas.width / 2, 28)
      }

      ctx.drawImage(img, padding, padding + headerHeight, canvasSize, canvasSize)
      URL.revokeObjectURL(url)

      const pngUrl = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = pngUrl
      a.download = `${downloadName || 'codigo-qr-sigper'}.png`
      a.click()
    }
    img.src = url
  }

  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <div
        ref={wrapperRef}
        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 shadow-2xs"
      >
        <QRCodeSVG
          value={value}
          size={size}
          level="M"
          bgColor="#ffffff"
          fgColor="#0f172a"
        />
      </div>
      {downloadName && (
        <button
          type="button"
          onClick={handleDownloadPng}
          className="no-print inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-800 hover:underline cursor-pointer"
        >
          <Download className="w-3 h-3" />
          Descargar PNG
        </button>
      )}
    </div>
  )
}
