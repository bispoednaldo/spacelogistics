import React, { useEffect, useState } from 'react';
import { useApp } from '../store';
import { useNav } from '../nav';
import { Card, Chips, Linha, SeletorMes, T } from '../ui';
import { brl, dbr, num, semana } from '../format';
import { somar } from '../stats';

export default function Dias() {
  const app = useApp(), nav = useNav(), hoje = app.hoje();
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [mot, setMot] = useState('');
  useEffect(() => { app.garantirMes(mes); }, [mes, app.boot]);
  const L = app.registros.filter((r) => r.data.startsWith(mes) && (!mot || r.mot === mot));
  const s = somar(L);
  return (
    <>
      <SeletorMes mes={mes} max={hoje.slice(0, 7)} onChange={setMes} />
      {app.gestor ? <Chips opcoes={[['', 'Todos'], ...app.boot!.usuarios.filter((u) => u.motorista).map((u) => [u.id, u.nome] as [string, string])]} valor={mot} onChange={setMot} /> : null}
      <Card>
        <T v="m">{num(s.dias)} dias · {num(s.ent)} entregues · {brl(s.ger)}</T>
        {L.map((r) => (
          <Linha key={r.data + r.mot} titulo={`${dbr(r.data)} ${semana(r.data)}${app.gestor ? ' · ' + app.nome(r.mot) : ''}`}
            sub={`${num(r.dia.ent)} entregues · ${num(r.dia.fal)} insucessos${app.travado(r.data, r.mot) ? ' · bloqueado' : ''}`}
            direita={brl(r.dia.gan)} subDireita={r.dia.dep ? `líq. ${brl(r.dia.gan - r.dia.dep)}` : undefined}
            onPress={() => nav.ir({ tela: 'registro', data: r.data, mot: r.mot })} />
        ))}
        {!L.length ? <T v="mut">Nenhum dia registrado neste mês.</T> : null}
      </Card>
    </>
  );
}
