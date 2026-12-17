import clsx from 'clsx'
import { Fragment, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAnchoredPosition, useDismiss } from './anchored.js'
import { IconCheckOutline16 } from './icons.js'
import styles from './Menu.module.css'

export type MenuOption = {
  key: string
  label?: string
  /** 第二行说明，给出时该选项变成两行高 */
  description?: string
  icon?: ReactNode
  /** 勾选态：右侧显示对勾，并由 aria-checked 播报 */
  checked?: boolean
  /** 模型这类互斥选项用 menuitemradio，开关用 menuitemcheckbox */
  role?: 'menuitem' | 'menuitemradio' | 'menuitemcheckbox'
  /** 在本项上方画一条分隔线，用来分组 */
  separated?: boolean
  danger?: boolean
  onSelect?: () => void
  /** 自定义整行内容（如滑块）；给出时忽略 label、icon、checked、role 与 onSelect */
  render?: ReactNode
}

/** 点击触发，默认向下展开、放不下时翻到上方；点外部或 Esc 关闭 */
export const Menu = ({
  options,
  children,
  menuClassName,
}: {
  options: MenuOption[]
  children: (props: { open: boolean; toggle: () => void }) => ReactNode
  menuClassName?: string
}) => {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  // 左侧对齐并再左移 5px，让菜单文字与触发元素图标对齐
  const { anchorRef, floatingRef, position } = useAnchoredPosition<HTMLSpanElement, HTMLDivElement>(
    open,
    { align: 'start', alignOffset: -5, offset: 4 }
  )
  useDismiss(open, [anchorRef, floatingRef], close)

  return (
    <>
      <span ref={anchorRef} className={styles.anchor}>
        {children({ open, toggle: () => setOpen((value) => !value) })}
      </span>
      {open
        ? createPortal(
            <div
              ref={floatingRef}
              className={clsx(styles.menu, menuClassName)}
              style={position ?? undefined}
              role="menu"
            >
              {options.map((option) => (
                <Fragment key={option.key}>
                  {option.separated ? <div className={styles.separator} role="separator" /> : null}
                  {option.render !== undefined ? (
                    <div className={styles.slot}>{option.render}</div>
                  ) : (
                    <div
                      role={option.role ?? 'menuitem'}
                      aria-checked={option.checked}
                      className={clsx(styles.option, option.danger && styles.danger)}
                      onClick={() => {
                        setOpen(false)
                        option.onSelect?.()
                      }}
                    >
                      <span className={styles.icon}>{option.icon}</span>
                      <span className={styles.text}>
                        <span className={styles.label}>{option.label}</span>
                        {option.description ? (
                          <span className={styles.description}>{option.description}</span>
                        ) : null}
                      </span>
                      {option.checked ? (
                        <span className={styles.check}>
                          <IconCheckOutline16 />
                        </span>
                      ) : null}
                    </div>
                  )}
                </Fragment>
              ))}
            </div>,
            document.body
          )
        : null}
    </>
  )
}
