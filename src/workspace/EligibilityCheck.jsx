import { useId, useState } from 'react'

export default function EligibilityCheck({ scheme }) {
  const id = useId()
  const [result, setResult] = useState(null)
  const marks = scheme.minPercentage
  const income = scheme.maxAnnualIncome
  const checkMarks = typeof marks === 'number'
  const checkIncome = typeof income === 'number'
  if (!checkMarks && !checkIncome) return <p className="cs-help">This listing has no published marks or income threshold.</p>
  return <form className="cs-edit" onSubmit={event => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const meetsMarks = !checkMarks || Number(values.get('marks')) >= marks
    const meetsIncome = !checkIncome || Number(values.get('income')) <= income
    setResult({ meetsMarks, meetsIncome })
  }} onChange={() => setResult(null)}>
    <div className="cs-fields">
      {checkMarks && <div className="cs-input"><label htmlFor={id + '-marks'}>Your marks (%)</label>
        <input id={id + '-marks'} name="marks" required type="number" min="0" max="100" step="0.01" />
        <small>Published minimum {marks}%</small></div>}
      {checkIncome && <div className="cs-input"><label htmlFor={id + '-income'}>Annual household income (₹)</label>
        <input id={id + '-income'} name="income" required type="number" min="0" max="2147483647" step="1" />
        <small>Published maximum ₹{new Intl.NumberFormat('en-IN').format(income)}</small></div>}
    </div>
    <div><button className="cs-button cs-primary" type="submit">Compare with published criteria</button></div>
    {result && <div className="cs-notice" role="status">
      <div><strong>{result.meetsMarks && result.meetsIncome ? 'Your entries meet the published thresholds.'
        : 'Your entries fall outside at least one published threshold.'}</strong>
        <small>Document review and other scheme rules can affect the final decision.</small></div>
    </div>}
  </form>
}
