# -*- mode: python ; coding: utf-8 -*-
# PyInstaller recipe for KindPDF.exe (Windows). Run through build_exe.bat.
#
# Produces packaging\dist\KindPDF\ — a folder with KindPDF.exe and everything it
# needs (Python, the backend, PyMuPDF, the window library and the built website).
# A folder ("onedir") build starts faster and trips antivirus less than a single
# self-extracting .exe ("onefile").

import os
from PyInstaller.utils.hooks import collect_all

ROOT = os.path.dirname(SPECPATH)                  # repo root (SPECPATH = this folder)

datas = [(os.path.join(ROOT, 'frontend', 'build'), 'frontend_build')]
binaries = []
hiddenimports = [
    'app',                                        # backend/app.py
    'waitress',
    'flask_sqlalchemy', 'flask_login', 'flask_cors',
    'sqlalchemy.dialects.sqlite',
]
for package in ('pymupdf', 'fitz', 'webview', 'clr_loader', 'pythonnet'):
    try:
        d, b, h = collect_all(package)
        datas += d; binaries += b; hiddenimports += h
    except Exception as e:                        # e.g. pythonnet missing on non-Windows test builds
        print(f'KindPDF spec: skipping {package}: {e}')

a = Analysis(
    [os.path.join(SPECPATH, 'kindpdf_desktop.py')],
    pathex=[os.path.join(ROOT, 'backend')],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    excludes=['tkinter', 'psycopg2', 'gunicorn', 'pytest'],
    noarchive=False,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name='KindPDF',
    icon=os.path.join(SPECPATH, 'kindpdf.ico'),
    console=False,                                # no black window
    upx=False,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    name='KindPDF',
    upx=False,
)
