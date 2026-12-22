import { MainButton, Screen, Title } from '../components/ui'
import { diagnoses } from '../lib/stations'
import { diagnose, useStation } from '../lib/store'

export function StationDiagnosis() {
  const { patient, sore } = useStation()
  return (
    <Screen>
      <Title subtitle={`${patient.name}, ${patient.age}, ${sore} shoulder pain`}>
        What do you
        <br />
        think it is?
      </Title>
      <div className="mt-20 flex flex-col gap-8">
        {diagnoses.map(({ id, label }, i) => (
          <button
            key={id}
            data-autofocus={i === 0 || undefined}
            onClick={() => diagnose(id)}
            className="rounded-[44px] border-2 border-edge bg-glass px-12 py-12 text-left text-[50px] leading-tight font-medium"
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex-1" />
      <MainButton
        data-autofocus={undefined}
        className="mb-24 border-2 border-edge bg-transparent text-paper"
        onClick={() => diagnose('unsure')}
      >
        I'm not sure
      </MainButton>
    </Screen>
  )
}
