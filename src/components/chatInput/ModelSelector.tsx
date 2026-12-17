import clsx from 'clsx'
import type { CSSProperties } from 'react'
import { useTranslate, type TranslationKey } from '../../i18n/index.js'
import type { ChatModel, ThinkingEffort } from '../../services/api/types.js'
import {
  formatPrice,
  priceFor,
  useBillingPeriod,
  type BillingPeriod,
} from '../../services/pricing.js'
import { setEffort, setModel, useSettings } from '../../services/settings.js'
import { Menu, type MenuOption } from '../base/Menu.js'
import { IconChevronDownOutline14 } from '../base/icons.js'
import styles from './ModelSelector.module.css'

const MODELS: { value: ChatModel; label: TranslationKey; description: TranslationKey }[] = [
  { value: 'deepseek-flash', label: 'modelFlash', description: 'modelFlashDesc' },
  { value: 'deepseek-v4-pro', label: 'modelPro', description: 'modelProDesc' },
]

/** 服务端只认这三档强度，none 单独表示关闭思考 */
const EFFORTS: ThinkingEffort[] = ['none', 'low', 'high', 'max']

const EFFORT_LABELS: Record<ThinkingEffort, TranslationKey> = {
  none: 'effortNone',
  low: 'effortLow',
  high: 'effortHigh',
  max: 'effortMax',
}

const LAST = EFFORTS.length - 1

/** 推理强度：四档滑块，轨道下方的刻度就是可停的位置 */
const EffortSlider = ({ effort }: { effort: ThinkingEffort }) => {
  const t = useTranslate()
  const index = Math.max(0, EFFORTS.indexOf(effort))
  return (
    <div className={styles.effort} role="group" aria-label={t('effortTitle')}>
      <div className={styles.effortHead}>
        <span className={styles.effortTitle}>{t('effortTitle')}</span>
        <span className={styles.effortValue}>{t(EFFORT_LABELS[effort])}</span>
      </div>
      <div className={styles.slider}>
        <input
          type="range"
          className={styles.range}
          min={0}
          max={LAST}
          step={1}
          value={index}
          aria-label={t('effortTitle')}
          aria-valuetext={t(EFFORT_LABELS[effort])}
          style={{ '--fill': `${(index / LAST) * 100}%` } as CSSProperties}
          onChange={(event) => setEffort(EFFORTS[Number(event.target.value)])}
        />
        <div className={styles.ticks} aria-hidden>
          {EFFORTS.map((value, position) => (
            <span
              key={value}
              className={clsx(styles.tick, value === effort && styles.tickActive)}
              style={{ '--t': position / LAST } as CSSProperties}
            >
              {t(EFFORT_LABELS[value])}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

/** 计费时段与当前单价：谷时整行变绿，两个模型并排比较 */
const BillingInfo = ({ model, period }: { model: ChatModel; period: BillingPeriod }) => {
  const t = useTranslate()
  const offPeak = period === 'offpeak'
  return (
    <div className={styles.billing}>
      <div className={styles.billingHead}>
        <span className={styles.billingTitle}>{t('billingPeriod')}</span>
        <span className={clsx(styles.billingValue, offPeak && styles.billingSaving)}>
          {t(offPeak ? 'billingOffPeakValue' : 'billingPeakValue')}
        </span>
      </div>
      <div className={styles.billingRule}>
        {t(offPeak ? 'billingRuleOffPeak' : 'billingRulePeak')}
      </div>
      <div className={styles.priceGrid}>
        <span className={styles.priceUnit}>{t('billingPerMillion')}</span>
        <span className={styles.priceHead}>{t('billingInput')}</span>
        <span className={styles.priceHead}>{t('billingOutput')}</span>
        {MODELS.map((item) => {
          const price = priceFor(item.value, period)
          const active = item.value === model
          return (
            <div key={item.value} className={styles.priceRow}>
              <span className={clsx(styles.priceModel, active && styles.priceModelActive)}>
                {t(item.label)}
              </span>
              <span className={clsx(styles.priceValue, active && styles.priceValueActive)}>
                {formatPrice(price.input)}
              </span>
              <span className={clsx(styles.priceValue, active && styles.priceValueActive)}>
                {formatPrice(price.output)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** 模型与推理强度：胶囊里只留一个入口 */
export const ModelSelector = () => {
  const t = useTranslate()
  const model = useSettings((state) => state.model)
  const effort = useSettings((state) => state.effort)
  const period = useBillingPeriod()
  const current = MODELS.find((item) => item.value === model) ?? MODELS[0]
  const name = t(current.label)

  const options: MenuOption[] = [
    ...MODELS.map((item) => ({
      key: item.value,
      label: t(item.label),
      description: t(item.description),
      role: 'menuitemradio' as const,
      checked: item.value === model,
      onSelect: () => setModel(item.value),
    })),
    {
      key: 'effort',
      separated: true,
      // 滑块不能像普通选项那样点一下就收起菜单
      render: <EffortSlider effort={effort} />,
    },
    {
      key: 'billing',
      separated: true,
      render: <BillingInfo model={model} period={period} />,
    },
  ]

  return (
    <Menu options={options} menuClassName={styles.menu}>
      {({ open, toggle }) => (
        <button
          type="button"
          className={clsx(styles.chip, open && styles.open)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={t('modelSelectorLabel', { model: name })}
          onClick={toggle}
        >
          <span className={styles.label}>{name}</span>
          {period === 'offpeak' ? (
            <span className={styles.offPeak}>{t('billingOffPeakBadge')}</span>
          ) : null}
          <span className={styles.chevron}>
            <IconChevronDownOutline14 />
          </span>
        </button>
      )}
    </Menu>
  )
}
