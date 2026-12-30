import React from "react";
import { Controller, type Control } from "react-hook-form";

import { Form, Input, Select, SelectItem } from "@heroui/react";

interface ProxySettingsProps {
  control: Control<AppSettings>;
}

const PROXY_TYPE_OPTIONS: { key: ProxyType; label: string }[] = [
  { key: "none", label: "不使用代理" },
  { key: "http", label: "HTTP 代理" },
  { key: "socks4", label: "SOCKS4 代理" },
  { key: "socks5", label: "SOCKS5 代理" },
];

const ProxySettings: React.FC<ProxySettingsProps> = ({ control }) => {
  return (
    <Form className="settings-panel settings-proxy" aria-labelledby="settings-proxy-title">
      <h2 id="settings-proxy-title">代理设置</h2>
      <p className="settings-description">选择 Biu 使用的网络代理，并填写连接信息。</p>
      <Controller
        control={control}
        name="proxySettings"
        render={({ field }) => {
          const value = field.value ?? {
            type: "none" as ProxyType,
            host: "",
            port: undefined,
            username: "",
            password: "",
          };

          const setProxy = (patch: Partial<ProxySettings>) => {
            field.onChange({
              ...value,
              ...patch,
            });
          };

          const showPassword = value.type === "http" || value.type === "socks5";

          return (
            <div className="settings-proxy-fields">
              <div className="w-[240px]">
                <Select
                  disallowEmptySelection
                  label="代理类型"
                  labelPlacement="outside"
                  classNames={{ popoverContent: "settings-popover" }}
                  aria-label="代理类型"
                  selectedKeys={new Set([value.type])}
                  onSelectionChange={keys => {
                    const next = Array.from(keys)[0] as ProxyType | undefined;
                    setProxy({
                      type: next ?? "none",
                    });
                  }}
                >
                  {PROXY_TYPE_OPTIONS.map(option => (
                    <SelectItem key={option.key}>{option.label}</SelectItem>
                  ))}
                </Select>
              </div>

              {(value.type === "http" || value.type === "socks4" || value.type === "socks5") && (
                <>
                  <div className="settings-proxy-row">
                    <Input label="主机" labelPlacement="outside" aria-label="代理主机" placeholder="主机"
                      value={value.host ?? ""} onValueChange={v => setProxy({ host: v })} />
                    <Input
                      label="端口"
                      labelPlacement="outside"
                      placeholder="端口"
                      aria-label="代理端口"
                      inputMode="numeric"
                      value={value.port ? String(value.port) : ""}
                      onValueChange={v => {
                        const trimmed = v.trim();
                        const num = Number(trimmed);
                        setProxy({ port: Number.isFinite(num) && num > 0 ? num : undefined });
                      }}
                    />
                  </div>

                  <div className="settings-proxy-row">
                    <Input
                      label="用户名"
                      labelPlacement="outside"
                      placeholder="用户名"
                      aria-label="代理用户名"
                      value={value.username ?? ""}
                      onValueChange={v => setProxy({ username: v })}
                    />
                    {showPassword && (
                      <Input
                        label="密码"
                        labelPlacement="outside"
                        placeholder="密码"
                        aria-label="代理密码"
                        type="password"
                        value={value.password ?? ""}
                        onValueChange={v => setProxy({ password: v })}
                      />
                    )}
                  </div>
                </>
              )}
            </div>
          );
        }}
      />
    </Form>
  );
};

export default ProxySettings;
