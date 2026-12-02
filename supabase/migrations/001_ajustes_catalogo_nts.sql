-- Ajustes al catálogo NTS 150 tras contrastarlo con el PDF oficial (numeral 5.3).
-- Ejecutar UNA vez si schema.sql ya había sido ejecutado antes de este cambio.
update public.catalogo_hallazgos_nts set sigla = null,
  representacion = 'Contorno rojo de las superficies comprometidas (sin sigla)' where codigo = 'RT';
update public.catalogo_hallazgos_nts set sigla = 'S', requiere_rango = true,
  representacion = 'Letra S en circunferencia azul entre los ápices de las piezas adyacentes' where codigo = 'SUP';
update public.catalogo_hallazgos_nts set representacion = 'Paréntesis invertido azul entre las piezas' where codigo = 'DIA';
update public.catalogo_hallazgos_nts set representacion = 'Flecha curva azul en sentido de la giroversión, a nivel oclusal' where codigo = 'GIR';
update public.catalogo_hallazgos_nts set representacion = 'Dos flechas curvas azules entrecruzadas a la altura de los números' where codigo = 'TRA';
update public.catalogo_hallazgos_nts set representacion = 'Dos circunferencias interceptadas azules encerrando los números' where codigo = 'FUS';
update public.catalogo_hallazgos_nts set representacion = 'Circunferencia azul encerrando el número' where codigo = 'GEM';
update public.catalogo_hallazgos_nts set representacion = 'Triángulo azul circunscribiendo el número' where codigo = 'CLA';
update public.catalogo_hallazgos_nts set representacion = 'Línea recta horizontal azul sobre las coronas de las piezas ausentes' where codigo = 'ETO';
update public.catalogo_hallazgos_nts set representacion = 'Línea horizontal (extensión del puente) con líneas verticales sobre los pilares, a nivel de ápices' where codigo = 'PF';
update public.catalogo_hallazgos_nts set representacion = 'Dos líneas horizontales paralelas a nivel de ápices' where codigo = 'PR';
update public.catalogo_hallazgos_nts set representacion = 'Dos líneas rectas paralelas horizontales sobre las coronas del maxilar' where codigo = 'PT';
update public.catalogo_hallazgos_nts set representacion = 'Cuadrados con cruz en los ápices de las piezas extremas, unidos por línea recta' where codigo = 'AOF';
update public.catalogo_hallazgos_nts set representacion = 'Línea en zig-zag a la altura de los ápices' where codigo = 'AOR';
insert into public.catalogo_hallazgos_nts (codigo, sigla, nombre, categoria, nivel, regla_color, requiere_rango, representacion)
values ('EM', null, 'Espigo-muñón', 'Espigo-muñón', 'pieza', 'segun_estado', false,
        'Línea vertical en la raíz unida a un cuadrado en la corona')
on conflict (codigo) do nothing;
