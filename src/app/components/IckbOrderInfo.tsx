'use client'
import {  Lightbulb } from "lucide-react";
import { useTranslation } from "react-i18next";

import styled from 'styled-components';
const Info = styled.div`
    width:480px;
    p{
        font-weight:400;
        line-height:20px;
        font-size:14px;
        color:#FFFFFFCC;
        margin:10px auto;
    }
    ul{
        list-style:disc;
        background:#FFFFFF0D;
        padding:4px 8px 4px 24px;
        border-radius:4px;
        line-height:20px;
        font-size:14px
    }
    li{
        padding:5px 0
    }
    /* NervDAO's config redefines purple, which leaves no CSS variable. */
    li.none::marker, li.none strong{
        /* purple-300: 400 is too dim here. */
        color: #aa95ff;
    }
    li.some::marker, li.all::marker, li.all strong{
        color: var(--color-emerald-400);
    }
    li.some strong{
        background-image: linear-gradient(90deg, #aa95ff, var(--color-emerald-400));
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
    }
    /* NervDAO's configured cyan-400. */
    li.way::marker, li.way strong{
        color: #47fff6;
    }
    .tips{
        border:1px solid #3CFF97;
        background: #3CFF971F;
        padding:12px 16px;
        border-radius:8px;
        color:#fff;
        margin:10px 0;
        h5{
            display:flex;
            align-items:center;
            font-size:14px;
            line-height:20px;
            font-weight:700
        }
    }
    @media (max-width: 640px) {
        width:100%;
    }
        
`;

interface IckbOrderInfoProps {
    title: string;
    desc: string;
    states?: { state: "none" | "some" | "all" | "way"; label: string; desc: string }[];
    tip?: string;
}

export function IckbOrderInfo(props: IckbOrderInfoProps) {
    const { t } = useTranslation();
    return (


        <Info >
            <h4>{props.title}</h4>
            <p>{props.desc}</p>
            {props.states && (
                <ul>
                    {props.states.map(({ state, label, desc }) => (
                        <li key={label} className={state}><strong>{label}</strong>{desc}</li>
                    ))}
                </ul>
            )}
            {props.tip && (
                <div className="tips">
                    <h5><Lightbulb size={18} /> {t("ickbOrderInfo.tip")}</h5>
                    <p>{props.tip}</p>
                </div>
            )}

        </Info>


    )
}

export default IckbOrderInfo;
